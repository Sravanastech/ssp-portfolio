package com.sravanaparimi.profile.telemetry;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Stores telemetry events. Never logs payload content. */
@Service
public class TelemetryService {
  private static final Logger LOG = LoggerFactory.getLogger(TelemetryService.class);
  static final int RETENTION_DAYS = 30;
  static final int MAX_ROWS = 50_000;
  private static final long PRUNE_EVERY_MILLIS = Duration.ofHours(1).toMillis();
  private static final String INSERT =
      "INSERT INTO telemetry_event(kind,name,value,rating,path,message,source,line,col,stack,"
          + "fingerprint,release,device) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)";

  private final JdbcTemplate db;
  private final LongSupplier clock;
  private final int maxRows;
  private final AtomicLong lastPrune;

  @org.springframework.beans.factory.annotation.Autowired
  public TelemetryService(JdbcTemplate db) {
    this(db, System::currentTimeMillis, MAX_ROWS);
  }

  TelemetryService(JdbcTemplate db, LongSupplier clock) {
    this(db, clock, MAX_ROWS);
  }

  TelemetryService(JdbcTemplate db, LongSupplier clock, int maxRows) {
    this.db = db;
    this.clock = clock;
    this.maxRows = maxRows;
    this.lastPrune = new AtomicLong(clock.getAsLong());
  }

  void ingest(TelemetryParser.Batch batch) {
    if (!batch.events().isEmpty()) {
      List<TelemetryParser.Event> events = batch.events();
      db.batchUpdate(
          INSERT,
          events,
          events.size(),
          (ps, e) -> {
            ps.setString(1, e.kind());
            ps.setString(2, e.name());
            ps.setObject(3, e.value());
            ps.setString(4, e.rating());
            ps.setString(5, e.path());
            ps.setString(6, e.message());
            ps.setString(7, e.source());
            ps.setObject(8, e.line());
            ps.setObject(9, e.col());
            ps.setString(10, e.stack());
            ps.setString(11, e.fingerprint());
            ps.setString(12, batch.release());
            ps.setString(13, batch.device());
          });
    }
    pruneIfDue();
  }

  /** Best effort: a failure here must never change the response being sent. */
  public void recordServerError(String name, String path) {
    try {
      db.update(
          "INSERT INTO telemetry_event(kind,name,path) VALUES ('server_error',?,?)",
          TelemetryParser.truncate(name == null ? "Exception" : name, 64),
          path == null ? null : TelemetryParser.truncate(TelemetryParser.stripQuery(path), 200));
    } catch (RuntimeException e) {
      LOG.warn("telemetry server_error insert failed: {}", e.getClass().getSimpleName());
    }
  }

  /** At most once per hour per process, on ingest: 30-day retention plus a hard row cap. */
  void pruneIfDue() {
    long now = clock.getAsLong();
    long last = lastPrune.get();
    if (now - last < PRUNE_EVERY_MILLIS || !lastPrune.compareAndSet(last, now)) return;
    try {
      db.update(
          "DELETE FROM telemetry_event WHERE created_at < now() - make_interval(days => ?)"
              + " OR id <= (SELECT id FROM telemetry_event ORDER BY id DESC OFFSET ? LIMIT 1)",
          RETENTION_DAYS,
          maxRows);
    } catch (RuntimeException e) {
      LOG.warn("telemetry prune failed: {}", e.getClass().getSimpleName());
    }
  }
}
