package com.sravanaparimi.profile.inquiries;

import com.sravanaparimi.profile.accounts.Actor;
import com.sravanaparimi.profile.accounts.AuthzException;
import com.sravanaparimi.profile.audit.AuditLog;
import com.sravanaparimi.profile.platform.EmailGateway;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Owner replies to inquiries. Deliberately not transactional: each statement commits on its own
 * so the outbound email is never sent while a DB transaction is open. Never logs or audits the
 * recipient address or the reply body.
 */
@Service
public class InquiryReplyService {
  private static final Logger log = LoggerFactory.getLogger(InquiryReplyService.class);
  static final int MAX_BODY = 5000;
  static final int HOURLY_LIMIT = 20;

  public record Created(UUID id, String status, Instant createdAt) {}

  public record ReplyView(
      UUID id, String authorName, String body, String status, Instant createdAt) {}

  private record Target(String name, String email, String message) {}

  private final JdbcTemplate db;
  private final EmailGateway email;
  private final AuditLog audit;

  public InquiryReplyService(JdbcTemplate db, EmailGateway email, AuditLog audit) {
    this.db = db;
    this.email = email;
    this.audit = audit;
  }

  public List<ReplyView> list(UUID inquiryId) {
    return db.query(
        "SELECT r.id, r.body, r.status, r.created_at,"
            + " trim(coalesce(a.first_name,'')||' '||coalesce(a.last_name,'')) AS author"
            + " FROM inquiry_replies r JOIN accounts a ON a.id = r.author_id"
            + " WHERE r.inquiry_id=? ORDER BY r.created_at, r.id",
        (rs, n) ->
            new ReplyView(
                rs.getObject("id", UUID.class),
                rs.getString("author"),
                rs.getString("body"),
                rs.getString("status"),
                rs.getTimestamp("created_at").toInstant()),
        inquiryId);
  }

  public Created reply(Actor actor, UUID inquiryId, String rawBody) {
    return reply(actor, inquiryId, rawBody, null);
  }

  /**
   * With an idempotency key, a repeat of the same (author, inquiry, key) returns the original
   * result and never sends again. The send outcome is recorded before anything else is written, so
   * a DB error after a successful send cannot report a failure and invite a duplicate.
   */
  public Created reply(Actor actor, UUID inquiryId, String rawBody, String key) {
    if (key != null && !key.matches("[a-zA-Z0-9_-]{16,128}")) throw new IllegalArgumentException();
    Target target = find(inquiryId);
    if (key != null) {
      Created existing = replay(actor, inquiryId, key);
      if (existing != null) return existing;
    }
    if (target.email() == null || target.email().isBlank()) throw AuthzException.noEmail();
    String body = rawBody == null ? "" : rawBody.strip();
    if (body.isEmpty() || body.length() > MAX_BODY) throw new IllegalArgumentException();
    Integer recent =
        db.queryForObject(
            "SELECT count(*) FROM inquiry_replies WHERE author_id=?"
                + " AND created_at > now() - interval '1 hour'",
            Integer.class,
            actor.accountId());
    if (recent != null && recent >= HOURLY_LIMIT) throw AuthzException.replyRateLimited();

    UUID replyId = UUID.randomUUID();
    Instant createdAt;
    try {
      createdAt =
          db.queryForObject(
                  "INSERT INTO inquiry_replies(id,inquiry_id,author_id,body,status,idempotency_key)"
                      + " VALUES (?,?,?,?,'sending',?) RETURNING created_at",
                  java.sql.Timestamp.class,
                  replyId,
                  inquiryId,
                  actor.accountId(),
                  body,
                  key)
              .toInstant();
    } catch (DuplicateKeyException race) {
      Created existing = key == null ? null : replay(actor, inquiryId, key);
      if (existing != null) return existing;
      throw race;
    }

    String status;
    String error = null;
    try {
      email.sendReply(replyId, target.email().strip(), target.name(), target.message(), body);
      status = "sent";
    } catch (Exception e) {
      status = "failed";
      error = e.getClass().getSimpleName();
    }
    // The provider outcome is final: persist it first, and never let a bookkeeping failure turn a
    // delivered message into a reported failure (the owner would retry and the visitor get two).
    try {
      if (status.equals("sent")) {
        db.update("UPDATE inquiry_replies SET status='sent' WHERE id=?", replyId);
        db.update("UPDATE inquiries SET replied_at=now() WHERE id=?", inquiryId);
      } else {
        db.update(
            "UPDATE inquiry_replies SET status='failed', error=? WHERE id=?",
            error.length() > 128 ? error.substring(0, 128) : error,
            replyId);
      }
    } catch (Exception e) {
      log.warn("reply {} outcome '{}' not recorded ({})", replyId, status, e.getClass().getSimpleName());
    }
    try {
      audit.record(
          actor.accountId(),
          "inquiry.reply",
          inquiryId.toString(),
          Map.of("replyId", replyId.toString(), "status", status));
    } catch (Exception e) {
      log.warn("reply {} audit not recorded ({})", replyId, e.getClass().getSimpleName());
    }
    if (status.equals("failed")) throw AuthzException.emailFailed();
    return new Created(replyId, status, createdAt);
  }

  /** The earlier result for this key, or null when the key is new. */
  private Created replay(Actor actor, UUID inquiryId, String key) {
    var rows =
        db.query(
            "SELECT id,status,created_at FROM inquiry_replies"
                + " WHERE author_id=? AND inquiry_id=? AND idempotency_key=?",
            (rs, n) ->
                new Created(
                    rs.getObject("id", UUID.class),
                    rs.getString("status"),
                    rs.getTimestamp("created_at").toInstant()),
            actor.accountId(),
            inquiryId,
            key);
    if (rows.isEmpty()) return null;
    Created original = rows.getFirst();
    return switch (original.status()) {
      case "sent" -> original;
      case "failed" -> throw AuthzException.emailFailed();
      default -> throw new AuthzException(
          HttpStatus.CONFLICT, "reply_in_progress", "This reply is still being sent");
    };
  }

  private Target find(UUID inquiryId) {
    var rows =
        db.query(
            "SELECT name,email,message FROM inquiries WHERE id=? AND NOT archived",
            (rs, n) ->
                new Target(rs.getString("name"), rs.getString("email"), rs.getString("message")),
            inquiryId);
    if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return rows.getFirst();
  }
}
