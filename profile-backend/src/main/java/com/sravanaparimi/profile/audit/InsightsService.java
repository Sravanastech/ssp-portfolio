package com.sravanaparimi.profile.audit;

import com.sravanaparimi.profile.accounts.Actor;
import com.sravanaparimi.profile.accounts.Permission;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Dashboard analytics. Days are UTC calendar days; the range is the last N days ending today
 * (inclusive) and the "previous" period is the N days before it. Each field is computed only when
 * the actor holds its permission. Never returns emails, phones or messages.
 */
@Service
public class InsightsService {
  /** All values are constants (never user input); the table is always aliased {@code t}. */
  private record Src(String table, String col, String where) {}

  private static final Src INQUIRIES = new Src("inquiries", "created_at", "TRUE");
  private static final Src REPLIES = new Src("inquiry_replies", "created_at", "t.status = 'sent'");
  private static final Src VISITORS = new Src("resume_visitor", "first_verified_at", "TRUE");
  private static final Src ADMIN_OK = new Src("audit_events", "created_at", "t.outcome = 'ok'");
  private static final Src DENIED = new Src("audit_events", "created_at", "t.outcome = 'denied'");

  private final JdbcTemplate db;

  public InsightsService(JdbcTemplate db) {
    this.db = db;
  }

  public Map<String, Object> compute(Actor actor, int days, LocalDate today) {
    LocalDate from = today.minusDays(days - 1L);
    LocalDate prevFrom = from.minusDays(days);
    LocalDate end = today.plusDays(1); // exclusive

    var range = new LinkedHashMap<String, Object>();
    range.put("days", days);
    range.put("from", from.toString());
    range.put("to", today.toString());

    var kpis = new LinkedHashMap<String, Object>();
    var series = new LinkedHashMap<String, Object>();
    var recent = new LinkedHashMap<String, Object>();

    if (actor.can(Permission.INQUIRIES_MANAGE)) {
      kpis.put(
          "openInquiries",
          db.queryForObject(
              "SELECT count(*) FROM inquiries WHERE NOT archived AND replied_at IS NULL",
              Integer.class));
      kpis.put("inquiries", compare(INQUIRIES, prevFrom, from, end));
      kpis.put("replies", compare(REPLIES, prevFrom, from, end));
      kpis.put("medianReplyHours", medianReplyHours(from, end));
      series.put("inquiries", daily(INQUIRIES, from, today));
      series.put("replies", daily(REPLIES, from, today));
      recent.put("inquiries", recentInquiries());
    }
    if (actor.can(Permission.PEOPLE_READ)) {
      kpis.put("resumeVisitors", compare(VISITORS, prevFrom, from, end));
      series.put("resumeVisitors", daily(VISITORS, from, today));
    }
    if (actor.can(Permission.CONTENT_EDIT)) {
      kpis.put(
          "pendingChanges",
          db.queryForObject(
              "SELECT count(*) FROM content_block WHERE draft IS NOT NULL"
                  + " OR draft_deleted OR draft_position IS NOT NULL",
              Integer.class));
      kpis.put("lastRelease", lastRelease());
    }
    if (actor.can(Permission.AUDIT_READ)) {
      kpis.put("deniedEvents", compare(DENIED, prevFrom, from, end));
      series.put("adminActions", daily(ADMIN_OK, from, today));
      recent.put("activity", activity());
    }
    if (actor.can(Permission.TEAM_MANAGE))
      kpis.put(
          "teamMembers",
          db.queryForObject(
              "SELECT count(*) FROM accounts WHERE role IS NOT NULL AND deleted_at IS NULL",
              Integer.class));

    var out = new LinkedHashMap<String, Object>();
    out.put("range", range);
    out.put("kpis", kpis);
    out.put("series", series);
    out.put("recent", recent);
    return out;
  }

  private static Timestamp utc(LocalDate d) {
    return Timestamp.from(d.atStartOfDay().toInstant(ZoneOffset.UTC));
  }

  /** One query: counts for [from, end) and [prevFrom, from). */
  private Map<String, Object> compare(Src s, LocalDate prevFrom, LocalDate from, LocalDate end) {
    String c = "t." + s.col();
    return db.queryForObject(
        "SELECT count(*) FILTER (WHERE "
            + c
            + " >= ?) AS cur, count(*) FILTER (WHERE "
            + c
            + " < ?) AS prev FROM "
            + s.table()
            + " t WHERE "
            + s.where()
            + " AND "
            + c
            + " >= ? AND "
            + c
            + " < ?",
        (rs, n) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("current", rs.getInt("cur"));
          m.put("previous", rs.getInt("prev"));
          return m;
        },
        utc(from),
        utc(from),
        utc(prevFrom),
        utc(end));
  }

  /** Zero-filled, oldest first, one point per UTC day. */
  private List<Map<String, Object>> daily(Src s, LocalDate from, LocalDate to) {
    return db.query(
        "SELECT d::date AS day, count(t.*) AS n FROM generate_series(?::date, ?::date,"
            + " interval '1 day') d LEFT JOIN "
            + s.table()
            + " t ON (t."
            + s.col()
            + " AT TIME ZONE 'UTC')::date = d::date AND "
            + s.where()
            + " GROUP BY d ORDER BY d",
        (rs, i) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("date", rs.getDate("day").toLocalDate().toString());
          m.put("count", rs.getInt("n"));
          return (Map<String, Object>) m;
        },
        java.sql.Date.valueOf(from),
        java.sql.Date.valueOf(to));
  }

  /** Median hours from inquiry creation to its first sent reply; that reply must fall in range. */
  private Double medianReplyHours(LocalDate from, LocalDate end) {
    Double v =
        db.queryForObject(
            "SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY"
                + " extract(epoch FROM (r.first_at - i.created_at)) / 3600.0)"
                + " FROM inquiries i JOIN (SELECT inquiry_id, min(created_at) AS first_at"
                + " FROM inquiry_replies WHERE status = 'sent' GROUP BY inquiry_id) r"
                + " ON r.inquiry_id = i.id WHERE r.first_at >= ? AND r.first_at < ?",
            Double.class,
            utc(from),
            utc(end));
    return v == null ? null : Math.round(v * 10.0) / 10.0;
  }

  private Map<String, Object> lastRelease() {
    List<Map<String, Object>> rows =
        db.query(
            "SELECT id, status, finished_at FROM site_release ORDER BY id DESC LIMIT 1",
            (rs, n) -> {
              var m = new LinkedHashMap<String, Object>();
              m.put("id", rs.getLong("id"));
              m.put("status", rs.getString("status"));
              var f = rs.getTimestamp("finished_at");
              m.put("finishedAt", f == null ? null : f.toInstant().toString());
              return (Map<String, Object>) m;
            });
    return rows.isEmpty() ? null : rows.getFirst();
  }

  private List<Map<String, Object>> recentInquiries() {
    return db.query(
        "SELECT id, name, created_at, replied_at IS NOT NULL AS replied FROM inquiries"
            + " WHERE NOT archived ORDER BY created_at DESC, id LIMIT 5",
        (rs, n) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("id", rs.getString("id"));
          m.put("name", rs.getString("name"));
          m.put("createdAt", rs.getTimestamp("created_at").toInstant().toString());
          m.put("replied", rs.getBoolean("replied"));
          return (Map<String, Object>) m;
        });
  }

  private List<Map<String, Object>> activity() {
    return db.query(
        "SELECT e.created_at, nullif(trim(coalesce(a.first_name,'')||' '||"
            + "coalesce(a.last_name,'')), '') AS name, e.action, e.outcome"
            + " FROM audit_events e LEFT JOIN accounts a ON a.id = e.actor"
            + " ORDER BY e.created_at DESC, e.id DESC LIMIT 10",
        (rs, n) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("at", rs.getTimestamp("created_at").toInstant().toString());
          m.put("actorName", rs.getString("name"));
          m.put("action", rs.getString("action"));
          m.put("outcome", rs.getString("outcome"));
          return (Map<String, Object>) m;
        });
  }
}
