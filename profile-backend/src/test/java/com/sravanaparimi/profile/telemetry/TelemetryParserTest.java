package com.sravanaparimi.profile.telemetry;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class TelemetryParserTest {
  static TelemetryParser.Batch parse(String json) {
    return TelemetryParser.parse(json.getBytes(StandardCharsets.UTF_8));
  }

  static String vital(String extra) {
    return "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":10,\"rating\":\"good\",\"path\":\"/\"" + extra + "}";
  }

  static String batch(String... events) {
    return "{\"release\":\"3d1aba6\",\"device\":\"mobile\",\"events\":[" + String.join(",", events) + "]}";
  }

  @Test
  void validVitalAndErrorAreKept() {
    var b =
        parse(
            batch(
                vital(""),
                "{\"kind\":\"error\",\"message\":\"TypeError: x\",\"source\":\"/a.js\",\"line\":1,\"col\":2,\"stack\":\"s\",\"path\":\"/a/\"}"));
    assertEquals("3d1aba6", b.release());
    assertEquals("mobile", b.device());
    assertEquals(2, b.events().size());
    assertEquals(16, b.events().get(1).fingerprint().length());
  }

  @Test
  void invalidEventsAreDroppedIndividually() {
    var b =
        parse(
            batch(
                vital(""),
                "{\"kind\":\"vital\",\"name\":\"FID\",\"value\":1,\"rating\":\"good\",\"path\":\"/\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":-1,\"rating\":\"good\",\"path\":\"/\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":\"1\",\"rating\":\"good\",\"path\":\"/\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1e999,\"rating\":\"good\",\"path\":\"/\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1,\"rating\":\"meh\",\"path\":\"/\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1,\"rating\":\"good\",\"path\":\"x\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1,\"rating\":\"good\",\"path\":\"/" + "a".repeat(200) + "\"}",
                "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1,\"rating\":\"good\"}",
                "{\"kind\":\"click\",\"path\":\"/\"}",
                "{\"path\":\"/\"}",
                "{\"kind\":\"error\",\"message\":\"  \",\"path\":\"/\"}",
                "{\"kind\":\"error\",\"path\":\"/\"}",
                "7"));
    assertEquals(1, b.events().size());
  }

  @Test
  void pathHasQueryAndHashStripped() {
    var e = parse(batch(vital("").replace("\"/\"", "\"/work/?a=1#top\""))).events().getFirst();
    assertEquals("/work/", e.path());
    assertEquals("/work/", TelemetryParser.path("/work/#x"));
  }

  @Test
  void errorFieldsAreTruncatedRedactedAndSourceQueryStripped() {
    String msg = "bad user a@b.com id 1234567 ok 12345 " + "m".repeat(400);
    String json =
        "{\"kind\":\"error\",\"message\":\"" + msg + "\",\"source\":\"/s.js?v=1\",\"stack\":\""
            + "s".repeat(3000) + " c@d.org 99999999\",\"path\":\"/\"}";
    var e = parse(batch(json)).events().getFirst();
    assertEquals(300, e.message().length());
    assertTrue(e.message().startsWith("bad user [redacted] id [redacted] ok 12345 "));
    assertEquals("/s.js", e.source());
    assertEquals(2000, e.stack().length());
    var short1 = parse(batch("{\"kind\":\"error\",\"message\":\"c@d.org 99999999\",\"stack\":\"c@d.org 99999999\",\"path\":\"/\"}")).events().getFirst();
    assertEquals("[redacted] [redacted]", short1.message());
    assertEquals("[redacted] [redacted]", short1.stack());
  }

  @Test
  void invalidReleaseAndDeviceBecomeNull() {
    var b =
        parse("{\"release\":\"bad release!\",\"device\":\"tv\",\"events\":[" + vital("") + "]}");
    assertNull(b.release());
    assertNull(b.device());
    assertNull(parse("{\"release\":\"" + "a".repeat(41) + "\",\"events\":[" + vital("") + "]}").release());
  }

  @Test
  void badLineColAreNull() {
    var e =
        parse(batch("{\"kind\":\"error\",\"message\":\"m\",\"line\":-1,\"col\":\"x\",\"path\":\"/\"}"))
            .events()
            .getFirst();
    assertNull(e.line());
    assertNull(e.col());
  }

  @Test
  void fingerprintIgnoresDigitsAndCase() {
    assertEquals(
        TelemetryParser.fingerprint("Error 12 at 7", "/a.js", 3),
        TelemetryParser.fingerprint("error 99 at 1", "/a.js", 3));
    assertNotEquals(
        TelemetryParser.fingerprint("e", "/a.js", 3), TelemetryParser.fingerprint("e", "/a.js", 4));
    assertEquals(TelemetryParser.fingerprint("e", null, null), TelemetryParser.fingerprint("e", null, null));
  }

  @Test
  void malformedBodiesThrow() {
    for (String bad :
        new String[] {
          "", "{", "[]", "null", "{}", "{\"events\":{}}", "{\"events\":[]}",
          "{\"events\":[" + String.join(",", java.util.Collections.nCopies(21, vital(""))) + "]}"
        })
      assertThrows(IllegalArgumentException.class, () -> parse(bad), bad);
  }

  @Test
  void twentyEventsAreAccepted() {
    assertEquals(20, parse(batch(java.util.Collections.nCopies(20, vital("")).toArray(String[]::new))).events().size());
  }

  @Test
  void urlQueriesAndFragmentsAreStrippedFromMessageAndStack() {
    String json =
        "{\"kind\":\"error\",\"message\":\"fail https://x.com/a/b?token=abc&u=1 then http://y.org/p#frag end\","
            + "\"stack\":\"at https://x.com/app.js?v=9:1:2\\n at (https://x.com/z#q)\",\"path\":\"/\"}";
    var e = parse(batch(json)).events().getFirst();
    assertEquals("fail https://x.com/a/b then http://y.org/p end", e.message());
    assertFalse(e.stack().contains("v=9"));
    assertFalse(e.stack().contains("#q"));
    assertTrue(e.stack().contains("https://x.com/app.js"));
  }

  @Test
  void pathIsRedactedToo() {
    var e = parse(batch(vital("").replace("\"/\"", "\"/u/a@b.com/1234567/ok\""))).events().getFirst();
    assertEquals("/u/[redacted]/[redacted]/ok", e.path());
  }
}
