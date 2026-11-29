package com.sravanaparimi.profile.telemetry;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Aggregates telemetry for the admin Site health page. p75 is linear-interpolated (percentile_cont). */
@Service
public class HealthReport {
  static final List<String> VITALS = List.of("LCP", "INP", "CLS", "FCP", "TTFB");

  private final JdbcTemplate db;

  public HealthReport(JdbcTemplate db) {
    this.db = db;
  }

  public Map<String, Object> compute(int days) {
    var out = new LinkedHashMap<String, Object>();
    out.put("days", days);
    out.put("vitals", vitals(days));
    out.put("clientErrors", clientErrors(days));
    out.put("serverErrors", serverErrors(days));
    return out;
  }

  private List<Map<String, Object>> vitals(int days) {
    var totals = new LinkedHashMap<String, Map<String, Object>>();
    for (String name : VITALS) {
      var m = new LinkedHashMap<String, Object>();
      m.put("name", name);
      m.put("p75", null);
      m.put("samples", 0);
      m.put("goodShare", null);
      m.put("byPath", new ArrayList<Map<String, Object>>());
      totals.put(name, m);
    }
    db.query(
        "SELECT name, percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75, count(*) AS n,"
            + " avg((rating = 'good')::int)::double precision AS good FROM telemetry_event"
            + " WHERE kind='vital' AND created_at >= now() - make_interval(days => ?)"
            + " GROUP BY name",
        rs -> {
          var m = totals.get(rs.getString("name"));
          if (m == null) return;
          m.put("p75", rs.getDouble("p75"));
          m.put("samples", rs.getInt("n"));
          m.put("goodShare", rs.getDouble("good"));
        },
        days);
    db.query(
        "SELECT name, path, p75, n FROM ("
            + " SELECT name, path, percentile_cont(0.75) WITHIN GROUP (ORDER BY value) AS p75,"
            + " count(*) AS n, row_number() OVER (PARTITION BY name ORDER BY count(*) DESC, path) AS rk"
            + " FROM telemetry_event WHERE kind='vital' AND path IS NOT NULL"
            + " AND created_at >= now() - make_interval(days => ?) GROUP BY name, path) t"
            + " WHERE rk <= 8 ORDER BY name, rk",
        rs -> {
          var m = totals.get(rs.getString("name"));
          if (m == null) return;
          var p = new LinkedHashMap<String, Object>();
          p.put("path", rs.getString("path"));
          p.put("p75", rs.getDouble("p75"));
          p.put("samples", rs.getInt("n"));
          @SuppressWarnings("unchecked")
          var list = (List<Map<String, Object>>) m.get("byPath");
          list.add(p);
        },
        days);
    return new ArrayList<>(totals.values());
  }

  private List<Map<String, Object>> clientErrors(int days) {
    return db.query(
        "SELECT fingerprint,"
            + " (array_agg(message ORDER BY created_at DESC))[1] AS message,"
            + " (array_agg(source ORDER BY created_at DESC))[1] AS source,"
            + " (array_agg(path ORDER BY created_at DESC))[1] AS path,"
            + " (array_agg(release ORDER BY created_at DESC))[1] AS release,"
            + " count(*) AS n, max(created_at) AS last_seen FROM telemetry_event"
            + " WHERE kind='error' AND fingerprint IS NOT NULL"
            + " AND created_at >= now() - make_interval(days => ?)"
            + " GROUP BY fingerprint ORDER BY n DESC, last_seen DESC LIMIT 20",
        (rs, i) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("fingerprint", rs.getString("fingerprint"));
          m.put("message", rs.getString("message"));
          m.put("source", rs.getString("source"));
          m.put("path", rs.getString("path"));
          m.put("release", rs.getString("release"));
          m.put("count", rs.getInt("n"));
          m.put("lastSeen", iso(rs.getTimestamp("last_seen")));
          return m;
        },
        days);
  }

  private List<Map<String, Object>> serverErrors(int days) {
    return db.query(
        "SELECT name, path, count(*) AS n, max(created_at) AS last_seen FROM telemetry_event"
            + " WHERE kind='server_error' AND created_at >= now() - make_interval(days => ?)"
            + " GROUP BY name, path ORDER BY n DESC, last_seen DESC LIMIT 20",
        (rs, i) -> {
          var m = new LinkedHashMap<String, Object>();
          m.put("name", rs.getString("name"));
          m.put("path", rs.getString("path"));
          m.put("count", rs.getInt("n"));
          m.put("lastSeen", iso(rs.getTimestamp("last_seen")));
          return m;
        },
        days);
  }

  private static String iso(Timestamp t) {
    return t.toInstant().toString();
  }
}
