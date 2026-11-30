package com.sravanaparimi.profile.telemetry;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Validates and sanitizes a telemetry batch. Pure: no I/O, no logging of payload content. */
final class TelemetryParser {
  static final int MAX_EVENTS = 20;
  static final int MAX_PATH = 200;
  static final int MAX_MESSAGE = 300;
  static final int MAX_SOURCE = 200;
  static final int MAX_STACK = 2000;

  private static final Set<String> VITALS = Set.of("LCP", "INP", "CLS", "FCP", "TTFB");
  private static final Set<String> RATINGS = Set.of("good", "needs-improvement", "poor");
  private static final Set<String> DEVICES = Set.of("mobile", "desktop");
  private static final Pattern RELEASE = Pattern.compile("[A-Za-z0-9._-]{1,40}");
  private static final Pattern EMAIL =
      Pattern.compile("[^\\s@<>\"']+@[^\\s@<>\"']+\\.[^\\s@<>\"']+");
  private static final Pattern URL_QUERY = Pattern.compile("(https?://[^\\s?#]+)[?#]\\S*");
  private static final Pattern DIGITS = Pattern.compile("\\d{6,}");
  private static final Pattern ANY_DIGITS = Pattern.compile("\\d+");
  private static final JsonMapper JSON = JsonMapper.builder().build();

  /** A sanitized event ready to insert. */
  record Event(
      String kind,
      String name,
      Double value,
      String rating,
      String path,
      String message,
      String source,
      Integer line,
      Integer col,
      String stack,
      String fingerprint) {}

  record Batch(String release, String device, List<Event> events) {}

  private TelemetryParser() {}

  /** Throws IllegalArgumentException when the body is not a JSON object with 1-20 events. */
  static Batch parse(byte[] body) {
    JsonNode root;
    try {
      root = JSON.readTree(body);
    } catch (Exception e) {
      throw new IllegalArgumentException("malformed");
    }
    if (root == null || !root.isObject()) throw new IllegalArgumentException("not an object");
    JsonNode events = root.get("events");
    if (events == null || !events.isArray() || events.isEmpty() || events.size() > MAX_EVENTS)
      throw new IllegalArgumentException("events");
    String release = text(root, "release");
    if (release == null || !RELEASE.matcher(release).matches()) release = null;
    String device = text(root, "device");
    if (device == null || !DEVICES.contains(device)) device = null;
    var out = new ArrayList<Event>();
    for (JsonNode e : events) {
      Event parsed = event(e);
      if (parsed != null) out.add(parsed);
    }
    return new Batch(release, device, out);
  }

  private static Event event(JsonNode e) {
    if (e == null || !e.isObject()) return null;
    String path = path(text(e, "path"));
    String kind = text(e, "kind");
    if (path == null || kind == null) return null;
    return switch (kind) {
      case "vital" -> vital(e, path);
      case "error" -> error(e, path);
      default -> null;
    };
  }

  private static Event vital(JsonNode e, String path) {
    String name = text(e, "name");
    String rating = text(e, "rating");
    JsonNode v = e.get("value");
    if (name == null || !VITALS.contains(name)) return null;
    if (rating == null || !RATINGS.contains(rating)) return null;
    if (v == null || !v.isNumber()) return null;
    double value = v.doubleValue();
    if (!Double.isFinite(value) || value < 0) return null;
    return new Event("vital", name, value, rating, path, null, null, null, null, null, null);
  }

  private static Event error(JsonNode e, String path) {
    String message = text(e, "message");
    if (message == null || message.isBlank()) return null;
    message = truncate(redact(message.strip()), MAX_MESSAGE);
    String source = stripQuery(text(e, "source"));
    if (source != null) source = truncate(source, MAX_SOURCE);
    Integer line = nonNegativeInt(e.get("line"));
    Integer col = nonNegativeInt(e.get("col"));
    String stack = text(e, "stack");
    if (stack != null) stack = truncate(redact(stack), MAX_STACK);
    return new Event(
        "error",
        null,
        null,
        null,
        path,
        message,
        source,
        line,
        col,
        stack,
        fingerprint(message, source, line));
  }

  /** Strips URL queries and fragments, emails and digit runs of 6 or more. */
  static String redact(String s) {
    String noQuery = URL_QUERY.matcher(s).replaceAll("$1");
    return DIGITS.matcher(EMAIL.matcher(noQuery).replaceAll("[redacted]")).replaceAll("[redacted]");
  }

  static String fingerprint(String message, String source, Integer line) {
    String normalized = ANY_DIGITS.matcher(message.toLowerCase()).replaceAll("#").strip();
    String input =
        normalized + "|" + (source == null ? "" : source) + "|" + (line == null ? "" : line);
    try {
      byte[] digest =
          MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest, 0, 8);
    } catch (java.security.NoSuchAlgorithmException ex) {
      throw new IllegalStateException(ex);
    }
  }

  /** Must start with '/', at most 200 chars as sent; query and hash are removed. */
  static String path(String raw) {
    if (raw == null || raw.length() > MAX_PATH || !raw.startsWith("/")) return null;
    var segments = stripQuery(raw).split("/", -1);
    for (int i = 0; i < segments.length; i++) segments[i] = redact(segments[i]);
    return String.join("/", segments);
  }

  static String stripQuery(String s) {
    if (s == null) return null;
    int q = s.indexOf('?');
    int h = s.indexOf('#');
    int cut = q < 0 ? h : h < 0 ? q : Math.min(q, h);
    return cut < 0 ? s : s.substring(0, cut);
  }

  static String truncate(String s, int max) {
    return s.length() <= max ? s : s.substring(0, max);
  }

  private static String text(JsonNode n, String field) {
    JsonNode v = n.get(field);
    return v != null && v.isString() ? v.stringValue() : null;
  }

  private static Integer nonNegativeInt(JsonNode v) {
    if (v == null || !v.isIntegralNumber() || !v.canConvertToInt() || v.intValue() < 0)
      return null;
    return v.intValue();
  }
}
