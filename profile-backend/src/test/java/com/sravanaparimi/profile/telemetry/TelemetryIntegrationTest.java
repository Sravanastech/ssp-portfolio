package com.sravanaparimi.profile.telemetry;

import static org.junit.jupiter.api.Assertions.*;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.sravanaparimi.profile.ProfileApplication;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.net.http.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class TelemetryIntegrationTest {
  @SuppressWarnings("resource") // stopped in @AfterAll
  static PostgreSQLContainer db =
      new PostgreSQLContainer("postgres:17.11-alpine").withDatabaseName("test_telemetry");

  static ConfigurableApplicationContext app;
  static HttpServer jwks;
  static RSAKey key;
  static String base, issuer;
  static JdbcTemplate sql;
  static JsonMapper json = JsonMapper.builder().build();

  @BeforeAll
  static void start() throws Exception {
    db.start();
    key = new RSAKeyGenerator(2048).keyID("test").generate();
    jwks = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    jwks.createContext(
        "/jwks",
        exchange -> {
          byte[] data = new JWKSet(key.toPublicJWK()).toString().getBytes();
          exchange.getResponseHeaders().set("Content-Type", "application/json");
          exchange.sendResponseHeaders(200, data.length);
          exchange.getResponseBody().write(data);
          exchange.close();
        });
    jwks.start();
    issuer = "http://127.0.0.1:" + jwks.getAddress().getPort() + "/";
    var spring = new SpringApplication(ProfileApplication.class);
    spring.setDefaultProperties(
        Map.of(
            "spring.profiles.active", "test",
            "spring.datasource.url", db.getJdbcUrl(),
            "spring.datasource.username", db.getUsername(),
            "spring.datasource.password", db.getPassword(),
            "spring.data.redis.port", "1",
            "profile.auth.jwks", issuer + "jwks",
            "profile.media.root", "target/test-media",
            "logging.level.root", "WARN"));
    app =
        spring.run(
            "--server.port=0",
            "--profile.media.root=target/test-media",
            "--profile.auth.issuer=" + issuer,
            "--profile.auth.audience=test-api");
    base = "http://localhost:" + app.getEnvironment().getProperty("local.server.port");
    sql = app.getBean(JdbcTemplate.class);
  }

  @AfterAll
  static void stop() {
    if (app != null) app.close();
    if (jwks != null) jwks.stop(0);
    db.stop();
  }

  @BeforeEach
  void clean() throws Exception {
    sql.update("DELETE FROM telemetry_event");
    provision("owner", "owner");
  }

  static String token(String subject) throws Exception {
    var claims =
        new JWTClaimsSet.Builder()
            .issuer(issuer)
            .subject(subject)
            .audience("test-api")
            .issueTime(new Date())
            .expirationTime(Date.from(Instant.now().plusSeconds(300)))
            .claim("amr", List.of("mfa"))
            .build();
    var jwt =
        new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test").build(), claims);
    jwt.sign(new RSASSASigner(key));
    return jwt.serialize();
  }

  static HttpResponse<String> post(String body) throws Exception {
    var b =
        HttpRequest.newBuilder(URI.create(base + "/api/public/telemetry"))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body));
    return HttpClient.newHttpClient().send(b.build(), HttpResponse.BodyHandlers.ofString());
  }

  static HttpResponse<String> get(String path, String subject) throws Exception {
    var b = HttpRequest.newBuilder(URI.create(base + path));
    if (subject != null) b.header("Authorization", "Bearer " + token(subject));
    return HttpClient.newHttpClient().send(b.GET().build(), HttpResponse.BodyHandlers.ofString());
  }

  static void provision(String subject, String role) throws Exception {
    var b =
        HttpRequest.newBuilder(URI.create(base + "/api/me"))
            .header("Authorization", "Bearer " + token(subject))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString("{\"firstName\":\"" + subject + "\"}"));
    int s = HttpClient.newHttpClient().send(b.build(), HttpResponse.BodyHandlers.ofString()).statusCode();
    assertTrue(s == 200 || s == 201);
    sql.update("UPDATE accounts SET role=? WHERE subject=?", role, subject);
  }

  static String vital(String name, double value, String rating, String path) {
    return "{\"kind\":\"vital\",\"name\":\"" + name + "\",\"value\":" + value + ",\"rating\":\""
        + rating + "\",\"path\":\"" + path + "\"}";
  }

  static String batch(String... events) {
    return "{\"release\":\"3d1aba6\",\"device\":\"mobile\",\"events\":[" + String.join(",", events) + "]}";
  }

  static void insertVital(String name, double v, String rating, String path, int daysAgo) {
    sql.update(
        "INSERT INTO telemetry_event(kind,name,value,rating,path,created_at)"
            + " VALUES ('vital',?,?,?,?, now() - make_interval(days => ?))",
        name, v, rating, path, daysAgo);
  }

  @Test
  @Order(1)
  void happyPathReturns202AndStoresSanitizedRows() throws Exception {
    var r =
        post(
            batch(
                vital("LCP", 2140.5, "good", "/work/?utm=1#x"),
                "{\"kind\":\"error\",\"message\":\"boom a@b.com 1234567\",\"source\":\"/a.js?v=2\",\"line\":3,\"col\":4,\"stack\":\"st\",\"path\":\"/about/\"}"));
    assertEquals(202, r.statusCode());
    assertEquals("", r.body());
    assertEquals(2, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
    assertEquals(
        "/work/",
        sql.queryForObject("SELECT path FROM telemetry_event WHERE kind='vital'", String.class));
    assertEquals(
        "3d1aba6",
        sql.queryForObject("SELECT release FROM telemetry_event WHERE kind='vital'", String.class));
    var row = sql.queryForMap("SELECT * FROM telemetry_event WHERE kind='error'");
    assertEquals("boom [redacted] [redacted]", row.get("message"));
    assertEquals("/a.js", row.get("source"));
    assertEquals(16, ((String) row.get("fingerprint")).length());
    assertEquals("mobile", row.get("device"));
  }

  @Test
  @Order(2)
  void invalidEventsDroppedIndividuallyStill202() throws Exception {
    assertEquals(
        202,
        post(batch(vital("LCP", 1, "good", "/"), vital("XYZ", 1, "good", "/"), "{\"kind\":\"x\"}"))
            .statusCode());
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
    assertEquals(202, post(batch(vital("XYZ", 1, "good", "/"))).statusCode());
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
  }

  @Test
  @Order(3)
  void malformedBodiesAre400() throws Exception {
    assertEquals(400, post("{not json").statusCode());
    assertEquals(400, post("{\"events\":[]}").statusCode());
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
  }

  @Test
  @Order(4)
  void oversizedBodyIs413() throws Exception {
    String big = batch(vital("LCP", 1, "good", "/")).replace("\"events\"", "\"pad\":\"" + "x".repeat(17000) + "\",\"events\"");
    assertEquals(413, post(big).statusCode());
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
  }

  @Test
  @Order(5)
  void chunkedOversizedBodyIs413() throws Exception {
    String big = "{\"pad\":\"" + "x".repeat(17000) + "\"}";
    var b =
        HttpRequest.newBuilder(URI.create(base + "/api/public/telemetry"))
            .POST(
                HttpRequest.BodyPublishers.fromPublisher(
                    HttpRequest.BodyPublishers.ofInputStream(
                        () -> new java.io.ByteArrayInputStream(big.getBytes()))))
            .build();
    assertEquals(
        413, HttpClient.newHttpClient().send(b, HttpResponse.BodyHandlers.ofString()).statusCode());
  }

  @Test
  @Order(6)
  void adminHealthRequiresAuthAndAuditRead() throws Exception {
    assertEquals(401, get("/api/admin/health", null).statusCode());
    provision("ed", "editor");
    assertEquals(403, get("/api/admin/health", "ed").statusCode());
    assertEquals(200, get("/api/admin/health", "owner").statusCode());
  }

  @Test
  @Order(7)
  void healthAggregatesP75AndShape() throws Exception {
    for (double v : new double[] {1000, 2000, 3000, 4000})
      insertVital("LCP", v, v <= 2000 ? "good" : "poor", "/", 1);
    insertVital("LCP", 9000, "poor", "/old/", 10); // outside 7d, inside 28d
    for (int i = 0; i < 10; i++) insertVital("CLS", 0.05, "good", "/p" + i + "/", 1);
    sql.update("INSERT INTO telemetry_event(kind,name,path) VALUES ('server_error','NullPointerException','/api/x')");
    for (int i = 0; i < 3; i++)
      sql.update(
          "INSERT INTO telemetry_event(kind,message,source,path,release,fingerprint)"
              + " VALUES ('error','E','/a.js','/w/','r1','ab12cd34ef56ab78')");

    var r = get("/api/admin/health?days=7", "owner");
    assertEquals(200, r.statusCode());
    assertEquals("no-store", r.headers().firstValue("Cache-Control").orElse(""));
    JsonNode j = json.readTree(r.body());
    assertEquals(7, j.get("days").asInt());
    assertEquals(5, j.get("vitals").size());
    JsonNode lcp = j.get("vitals").get(0);
    assertEquals("LCP", lcp.get("name").asString());
    assertEquals(3250.0, lcp.get("p75").asDouble(), 0.001); // linear interpolation of 1000..4000
    assertEquals(4, lcp.get("samples").asInt());
    assertEquals(0.5, lcp.get("goodShare").asDouble(), 0.001);
    assertEquals(1, lcp.get("byPath").size());
    JsonNode inp = j.get("vitals").get(1);
    assertEquals("INP", inp.get("name").asString());
    assertTrue(inp.get("p75").isNull());
    assertEquals(0, inp.get("samples").asInt());
    assertTrue(inp.get("goodShare").isNull());
    assertEquals(0, inp.get("byPath").size());
    JsonNode cls = j.get("vitals").get(2);
    assertEquals(8, cls.get("byPath").size());
    assertEquals("ab12cd34ef56ab78", j.get("clientErrors").get(0).get("fingerprint").asString());
    assertEquals(3, j.get("clientErrors").get(0).get("count").asInt());
    assertEquals("r1", j.get("clientErrors").get(0).get("release").asString());
    assertNotNull(Instant.parse(j.get("clientErrors").get(0).get("lastSeen").asString()));
    assertEquals("NullPointerException", j.get("serverErrors").get(0).get("name").asString());
    assertEquals("/api/x", j.get("serverErrors").get(0).get("path").asString());

    JsonNode wide = json.readTree(get("/api/admin/health?days=28", "owner").body());
    assertEquals(28, wide.get("days").asInt());
    assertEquals(5, wide.get("vitals").get(0).get("samples").asInt());
    assertEquals(7, json.readTree(get("/api/admin/health", "owner").body()).get("days").asInt());
  }

  @Test
  @Order(8)
  void healthRejectsOtherDays() throws Exception {
    assertEquals(400, get("/api/admin/health?days=30", "owner").statusCode());
    assertEquals(400, get("/api/admin/health?days=abc", "owner").statusCode());
  }

  @Test
  @Order(9)
  void serverErrorIsRecordedOnForced500() throws Exception {
    sql.execute("ALTER TABLE accounts RENAME TO accounts_x");
    try {
      assertEquals(500, get("/api/admin/health?days=7", "owner").statusCode());
    } finally {
      sql.execute("ALTER TABLE accounts_x RENAME TO accounts");
    }
    awaitServerErrors();
    var row = sql.queryForMap("SELECT * FROM telemetry_event WHERE kind='server_error'");
    assertEquals("/api/admin/health", row.get("path"));
    assertNotNull(row.get("name"));
    assertNull(row.get("message"));
    assertNull(row.get("stack"));
  }

  @Test
  @Order(10)
  void serverErrorInsertFailureNeverBreaksResponse() throws Exception {
    sql.execute("ALTER TABLE accounts RENAME TO accounts_x");
    sql.execute("ALTER TABLE telemetry_event RENAME TO telemetry_event_x");
    try {
      assertEquals(500, get("/api/admin/health", "owner").statusCode());
    } finally {
      sql.execute("ALTER TABLE telemetry_event_x RENAME TO telemetry_event");
      sql.execute("ALTER TABLE accounts_x RENAME TO accounts");
    }
  }

  private static List<String> serverErrors() {
    return sql.queryForList(
        "SELECT name || ' ' || path FROM telemetry_event WHERE kind='server_error'", String.class);
  }

  /** The filter records after the response is flushed, so poll briefly for the expected row. */
  private static List<String> awaitServerErrors() throws InterruptedException {
    for (int i = 0; i < 40 && serverErrors().isEmpty(); i++) Thread.sleep(50);
    Thread.sleep(100); // leave room for an (unwanted) duplicate
    return serverErrors();
  }

  @Test
  @Order(10)
  void unknownRuntimeExceptionIsRecordedExactlyOnce() throws Exception {
    get("/api/_fault/odd?q=1", "owner");
    assertEquals(List.of("OddFailure /api/_fault/odd"), awaitServerErrors());
  }

  @Test
  @Order(10)
  void apiErrorsHandledFiveHundredIsRecordedOnceWithRealClassName() throws Exception {
    assertEquals(500, get("/api/_fault/handled", "owner").statusCode());
    assertEquals(List.of("IllegalStateException /api/_fault/handled"), awaitServerErrors());
  }

  @Test
  @Order(10)
  void plainFiveHundredWithoutExceptionIsRecordedAsHttpStatus() throws Exception {
    assertEquals(502, get("/api/_fault/status", "owner").statusCode());
    assertEquals(List.of("HTTP_502 /api/_fault/status"), awaitServerErrors());
  }

  @Test
  @Order(10)
  void clientErrorsAreNotRecorded() throws Exception {
    assertEquals(400, get("/api/_fault/client", "owner").statusCode());
    assertEquals(401, get("/api/_fault/client", null).statusCode());
    assertEquals(400, get("/api/admin/health?days=3", "owner").statusCode());
    assertEquals(List.of(), serverErrors());
  }

  @Test
  @Order(11)
  void pruneDeletesOldRowsAtMostHourly() {
    long[] now = {0};
    var svc = new TelemetryService(sql, () -> now[0]);
    insertVital("LCP", 1, "good", "/", 31);
    insertVital("LCP", 1, "good", "/", 1);
    svc.pruneIfDue(); // too soon
    assertEquals(2, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
    now[0] = 3_600_001L;
    svc.pruneIfDue();
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
    insertVital("LCP", 1, "good", "/", 31);
    now[0] += 1000;
    svc.pruneIfDue(); // within the hour: untouched
    assertEquals(2, sql.queryForObject("SELECT count(*) FROM telemetry_event", Integer.class));
  }

  @Test
  @Order(11)
  void pruneAlsoCapsRowCountKeepingNewest() {
    var svc = new TelemetryService(sql, () -> 3_600_001L, 3);
    for (int i = 0; i < 5; i++) insertVital("LCP", i, "good", "/", 0);
    // clock starts at 3_600_001 inside the ctor, so advance by constructing with a lagging clock
    long[] now = {0};
    svc = new TelemetryService(sql, () -> now[0], 3);
    now[0] = 3_600_001L;
    svc.pruneIfDue();
    var kept = sql.queryForList("SELECT value FROM telemetry_event ORDER BY id", Double.class);
    assertEquals(List.of(2.0, 3.0, 4.0), kept);
  }

  @Test
  @Order(12)
  void lockdownPolicyExists() {
    assertEquals(
        1,
        sql.queryForObject(
            "SELECT count(*) FROM pg_policies WHERE tablename='telemetry_event'", Integer.class));
    assertEquals(
        Boolean.TRUE,
        sql.queryForObject(
            "SELECT relrowsecurity FROM pg_class WHERE relname='telemetry_event'", Boolean.class));
  }

  @Test
  @Order(99)
  void rateLimitReturns429AfterTenRequests() throws Exception {
    int limited = 0;
    for (int i = 0; i < 80 && limited == 0; i++) {
      var r = post(batch(vital("LCP", 1, "good", "/")));
      if (r.statusCode() == 429) {
        limited = i;
        assertTrue(r.headers().firstValue("Retry-After").isPresent());
      }
    }
    assertTrue(limited > 0 && limited <= 10, "limited at " + limited);
  }
}
