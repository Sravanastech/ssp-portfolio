package com.sravanaparimi.profile.studio;

import com.sravanaparimi.profile.accounts.Authz;
import com.sravanaparimi.profile.accounts.Permission;
import com.sravanaparimi.profile.audit.AuditLog;
import java.time.Instant;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Publishing: drafts become published, a frozen snapshot becomes a release, the build is told. */
@Service
public class ReleaseService {
  private static final Logger log = LoggerFactory.getLogger(ReleaseService.class);
  /** Finished releases (failed/superseded) kept for rollback; live and in-flight rows are never pruned. */
  static final int KEEP_RELEASES = 3;
  /** A release still queued/building after this long is reported failed (runs time out sooner). */
  static final int STUCK_MINUTES = 30;
  private static final String COLS = "id,status,note,created_by,created_at,finished_at,run_url";

  public record ReleaseView(
      long id,
      String status,
      String note,
      UUID createdBy,
      Instant createdAt,
      Instant finishedAt,
      String runUrl) {}

  private final JdbcTemplate db;
  private final TransactionTemplate tx;
  private final BlockRepository blocks;
  private final BlockValidator validator;
  private final SnapshotAssembler assembler;
  private final BlockSplitter splitter;
  private final ReleaseDispatcher dispatcher;
  private final Authz authz;
  private final AuditLog audit;
  private final JsonMapper json;

  public ReleaseService(
      JdbcTemplate db,
      PlatformTransactionManager txManager,
      BlockRepository blocks,
      BlockValidator validator,
      SnapshotAssembler assembler,
      BlockSplitter splitter,
      ReleaseDispatcher dispatcher,
      Authz authz,
      AuditLog audit,
      JsonMapper json) {
    this.db = db;
    this.tx = new TransactionTemplate(txManager);
    this.blocks = blocks;
    this.validator = validator;
    this.assembler = assembler;
    this.splitter = splitter;
    this.dispatcher = dispatcher;
    this.authz = authz;
    this.audit = audit;
    this.json = json;
  }

  public ReleaseView publish(Jwt jwt, String note) {
    var actor = authz.require(jwt, Permission.CONTENT_PUBLISH).accountId();
    // Refuse before anything is committed: drafts must not turn into "published" if no build can run.
    var unusable = dispatcher.unusableReason();
    if (unusable.isPresent()) {
      log.warn("Publish refused, dispatch unusable: {}", unusable.get());
      throw StudioException.dispatchUnavailable();
    }
    long id = Objects.requireNonNull(tx.execute(s -> publishInTransaction(actor, note)));
    return dispatchAndReload(id);
  }

  private long publishInTransaction(UUID actor, String note) {
    var pending = blocks.lockPending();
    if (pending.isEmpty()) return retryFailed(actor, note);
    var errors = new ArrayList<Map<String, Object>>();
    for (var b : pending) {
      if (b.draft() == null || b.draftDeleted()) continue;
      for (var v : validator.validate(b.type(), b.slug(), b.draft()))
        errors.add(
            Map.of("id", b.id(), "type", b.type(), "path", v.path(), "message", v.message()));
    }
    if (!errors.isEmpty()) throw StudioException.invalid(errors);
    var ops = new ArrayList<Map<String, Object>>();
    for (var b : pending) {
      if (b.draftDeleted()) blocks.delete(b.id());
      else blocks.publish(b, actor);
      ops.add(
          Map.of(
              "id", b.id().toString(),
              "type", b.type(),
              "op", b.draftDeleted() ? "delete" : "publish"));
    }
    long release = insertRelease(assembleLive(), note, actor);
    audit.record(
        actor,
        "release.publish",
        Long.toString(release),
        Map.of("releaseId", release, "blocks", ops));
    return release;
  }

  /**
   * Nothing pending: if the newest release failed (dispatch error, timeout), publishing again
   * re-releases the current published content instead of refusing with nothing_to_publish.
   */
  private long retryFailed(UUID actor, String note) {
    expireStuck();
    var latest =
        db.queryForList(
            "SELECT id FROM site_release WHERE status='failed' AND id=(SELECT max(id) FROM site_release)",
            Long.class);
    if (latest.isEmpty()) throw StudioException.nothingToPublish();
    long failedId = latest.getFirst();
    long release =
        insertRelease(assembleLive(), note != null ? note : "Retry of release #" + failedId, actor);
    audit.record(
        actor,
        "release.retry",
        Long.toString(release),
        Map.of("releaseId", release, "retryOf", failedId));
    return release;
  }

  /** Newest first. Lazily fails releases stuck queued/building past {@link #STUCK_MINUTES}. */
  public List<ReleaseView> list(Jwt jwt) {
    authz.require(jwt, Permission.CONTENT_EDIT);
    expireStuck();
    return db.query("SELECT " + COLS + " FROM site_release ORDER BY id DESC", (rs, n) -> view(rs));
  }

  private void expireStuck() {
    db.update(
        "UPDATE site_release SET status='failed', finished_at=now()"
            + " WHERE status IN ('queued','building')"
            + " AND created_at < now() - make_interval(mins => ?)",
        STUCK_MINUTES);
  }

  /**
   * Re-releases an older snapshot as a new release and sets every block's published state back to
   * that snapshot, so a later unrelated publish cannot silently re-deploy the rolled-back content.
   * Unpublished drafts are kept.
   */
  public ReleaseView rollback(Jwt jwt, long fromId) {
    var actor = authz.require(jwt, Permission.CONTENT_PUBLISH).accountId();
    long id =
        Objects.requireNonNull(
            tx.execute(
                s -> {
                  var snapshot =
                      db.queryForList(
                          "SELECT snapshot::text FROM site_release WHERE id=? FOR SHARE",
                          String.class,
                          fromId);
                  if (snapshot.isEmpty()) throw StudioException.notFound("Release");
                  JsonNode content = json.readTree(snapshot.getFirst());
                  blocks.restorePublished(splitter.split(content), actor);
                  long release = insertRelease(content, "Rollback to release #" + fromId, actor);
                  audit.record(
                      actor,
                      "release.rollback",
                      Long.toString(release),
                      Map.of("releaseId", release, "from", fromId));
                  return release;
                }));
    return dispatchAndReload(id);
  }

  /** The frozen snapshot of a release as raw JSON (for the CI build). */
  public String snapshotJson(long id) {
    var rows = db.queryForList("SELECT snapshot::text FROM site_release WHERE id=?", String.class, id);
    if (rows.isEmpty()) throw StudioException.notFound("Release");
    return rows.getFirst();
  }

  /** The frozen snapshot of the newest live release, or empty when none ever went live. */
  public Optional<String> latestLiveSnapshotJson() {
    return db
        .queryForList(
            "SELECT snapshot::text FROM site_release WHERE status='live' ORDER BY id DESC LIMIT 1",
            String.class)
        .stream()
        .findFirst();
  }

  private static int rank(String status) {
    return switch (status) {
      case "queued" -> 0;
      case "building" -> 1;
      default -> 2; // live, failed, superseded: nothing follows
    };
  }

  /**
   * Status reported by the CI run. Only forward moves queued -> building -> live|failed; repeating
   * the current status is a no-op. A release going live supersedes the older live ones.
   */
  public ReleaseView reportStatus(long id, String status, String runUrl) {
    if (!Set.of("building", "live", "failed").contains(status))
      throw new IllegalArgumentException("status");
    return Objects.requireNonNull(
        tx.execute(
            s -> {
              var current =
                  db.queryForList(
                      "SELECT status FROM site_release WHERE id=? FOR UPDATE", String.class, id);
              if (current.isEmpty()) throw StudioException.notFound("Release");
              String now = current.getFirst();
              if (!now.equals(status)) {
                if (rank(status) <= rank(now))
                  throw new StudioException(
                      org.springframework.http.HttpStatus.CONFLICT,
                      "invalid_transition",
                      "Release is already " + now,
                      Map.of());
                boolean done = !status.equals("building");
                db.update(
                    "UPDATE site_release SET status=?, run_url=COALESCE(?, run_url),"
                        + " finished_at=CASE WHEN ? THEN now() ELSE finished_at END WHERE id=?",
                    status,
                    runUrl,
                    done,
                    id);
                if (status.equals("live"))
                  db.update(
                      "UPDATE site_release SET status='superseded', finished_at=COALESCE(finished_at, now())"
                          + " WHERE id<? AND status IN ('live','queued','building')",
                      id);
                audit.record(
                    null, "release.status", Long.toString(id), Map.of("releaseId", id, "status", status));
              }
              return db.queryForObject(
                  "SELECT id,status,note,created_by,created_at,finished_at,run_url FROM site_release"
                      + " WHERE id=?",
                  (rs, n) -> view(rs),
                  id);
            }));
  }

  private JsonNode assembleLive() {
    return assembler.assemble(
        blocks.all().stream().filter(b -> b.published() != null).map(Block::livePart).toList());
  }

  private long insertRelease(JsonNode snapshot, String note, UUID actor) {
    long id =
        db.queryForObject(
            "INSERT INTO site_release(snapshot,status,note,created_by)"
                + " VALUES (?::jsonb,'queued',?,?) RETURNING id",
            Long.class,
            json.writeValueAsString(snapshot),
            note,
            actor);
    expireStuck();
    // Only finished, non-live rows are prunable: the live release (a rollback target and the record
    // of what is deployed) and queued/building ones (a CI run may still fetch them) always stay.
    db.update(
        "DELETE FROM site_release WHERE status IN ('failed','superseded') AND id NOT IN"
            + " (SELECT id FROM site_release ORDER BY id DESC LIMIT ?)",
        KEEP_RELEASES);
    return id;
  }

  private ReleaseView dispatchAndReload(long id) {
    try {
      dispatcher.dispatch(id);
    } catch (Exception e) {
      log.warn("Release {} dispatch failed: {}", id, e.getMessage());
      db.update(
          "UPDATE site_release SET status='failed', finished_at=now() WHERE id=?", id);
    }
    return db.queryForObject(
        "SELECT id,status,note,created_by,created_at,finished_at,run_url FROM site_release"
            + " WHERE id=?",
        (rs, n) -> view(rs),
        id);
  }

  private static ReleaseView view(java.sql.ResultSet rs) throws java.sql.SQLException {
    return new ReleaseView(
        rs.getLong("id"),
        rs.getString("status"),
        rs.getString("note"),
        rs.getObject("created_by", UUID.class),
        rs.getTimestamp("created_at").toInstant(),
        rs.getTimestamp("finished_at") == null ? null : rs.getTimestamp("finished_at").toInstant(),
        rs.getString("run_url"));
  }
}
