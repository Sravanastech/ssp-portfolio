package com.sravanaparimi.profile.audit;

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
import java.nio.file.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class AdminInsightsIntegrationTest {
  @SuppressWarnings("resource") // stopped in @AfterAll
  static PostgreSQLContainer db =
      new PostgreSQLContainer("postgres:17.11-alpine").withDatabaseName("test_insights");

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
  void clean() {
    sql.update("DELETE FROM inquiry_replies");
    sql.update("DELETE FROM outbox");
    sql.update("DELETE FROM inquiries");
    sql.update("DELETE FROM resume_visitor");
    sql.update("DELETE FROM content_block");
    sql.update("DELETE FROM site_release");
    sql.update("DELETE FROM audit_events");
    sql.update("UPDATE accounts SET role=NULL, can_publish=false WHERE subject <> 'owner'");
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

  static HttpResponse<String> call(String method, String path, String subject, String body)
      throws Exception {
    var b = HttpRequest.newBuilder(URI.create(base + path));
    b.header("Authorization", "Bearer " + token(subject)).header("Content-Type", "application/json");
    b.method(
        method,
        body == null
            ? HttpRequest.BodyPublishers.noBody()
            : HttpRequest.BodyPublishers.ofString(body));
    return HttpClient.newHttpClient().send(b.build(), HttpResponse.BodyHandlers.ofString());
  }

  static void provision(String subject, String role, boolean canPublish) throws Exception {
    int s = call("POST", "/api/me", subject, "{\"firstName\":\"" + subject + "\"}").statusCode();
    assertTrue(s == 200 || s == 201);
    sql.update(
        "UPDATE accounts SET role=?, can_publish=? WHERE subject=?", role, canPublish, subject);
  }

  static JsonNode get(String subject, String query) throws Exception {
    var r = call("GET", "/api/admin/insights" + query, subject, null);
    assertEquals(200, r.statusCode(), r.body());
    assertEquals("no-store", r.headers().firstValue("Cache-Control").orElse(""));
    return json.readTree(r.body());
  }

  /** UTC midnight of today minus daysAgo, plus hours. */
  static Timestamp at(int daysAgo, int hours) {
    return Timestamp.from(
        Instant.now().truncatedTo(ChronoUnit.DAYS).minus(daysAgo, ChronoUnit.DAYS).plus(hours, ChronoUnit.HOURS));
  }

  static UUID inquiry(String name, Timestamp created, boolean archived) {
    UUID id = UUID.randomUUID();
    sql.update(
        "INSERT INTO inquiries(id,idempotency_key,payload_hash,name,email,phone,message,archived,created_at)"
            + " VALUES (?,?,'h',?,'jane@example.com','+15550001111','secret message body',?,?)",
        id,
        id.toString(),
        name,
        archived,
        created);
    return id;
  }

  static void reply(UUID inquiry, Timestamp created, String status) {
    UUID author = sql.queryForObject("SELECT id FROM accounts WHERE subject='owner'", UUID.class);
    sql.update(
        "INSERT INTO inquiry_replies(id,inquiry_id,author_id,body,status,created_at)"
            + " VALUES (?,?,?,'reply body',?,?)",
        UUID.randomUUID(),
        inquiry,
        author,
        status,
        created);
    if (status.equals("sent"))
      sql.update("UPDATE inquiries SET replied_at=? WHERE id=? AND replied_at IS NULL", created, inquiry);
  }

  static void audit(String action, String outcome, Timestamp created) {
    UUID actor = sql.queryForObject("SELECT id FROM accounts WHERE subject='owner'", UUID.class);
    sql.update(
        "INSERT INTO audit_events(actor,action,resource,outcome,created_at) VALUES (?,?,'r',?,?)",
        actor,
        action,
        outcome,
        created);
  }

  static void seed() {
    // current 30d: A (created D-3 10:00, first reply +6h, plus later reply), B (D-2 01:00, +3h)
    UUID a = inquiry("Jane", at(3, 10), false);
    reply(a, at(3, 16), "sent");
    reply(a, at(2, 20), "sent");
    UUID b = inquiry("Bob", at(2, 1), false);
    reply(b, at(2, 4), "sent");
    inquiry("Archived", at(1, 5), true);
    inquiry("Dee", at(1, 8), false); // open, unreplied
    // previous 30d: C (D-40), replied D-40 +2h
    UUID c = inquiry("Old", at(40, 3), false);
    reply(c, at(40, 5), "sent");
    // failed reply must not count anywhere
    reply(b, at(1, 1), "failed");

    sql.update(
        "INSERT INTO resume_visitor(id,email,first_verified_at,last_verified_at)"
            + " VALUES (?, 'v1@example.com', ?, ?)",
        UUID.randomUUID(), at(1, 2), at(1, 2));
    for (int i = 0; i < 2; i++)
      sql.update(
          "INSERT INTO resume_visitor(id,email,first_verified_at,last_verified_at)"
              + " VALUES (?, ?, ?, ?)",
          UUID.randomUUID(), "old" + i + "@example.com", at(35, 2), at(35, 2));

    audit("studio.save", "ok", at(1, 3));
    audit("studio.save", "ok", at(1, 4));
    audit("inquiry.reply", "denied", at(2, 3));
    audit("studio.save", "denied", at(45, 3)); // previous period

    sql.update(
        "INSERT INTO content_block(id,type,slug,draft) VALUES (?, 't', 'draft', '{}'::jsonb)",
        UUID.randomUUID());
    sql.update(
        "INSERT INTO content_block(id,type,slug,draft_deleted) VALUES (?, 't', 'del', true)",
        UUID.randomUUID());
    sql.update(
        "INSERT INTO content_block(id,type,slug) VALUES (?, 't', 'clean')", UUID.randomUUID());
    sql.update(
        "INSERT INTO site_release(snapshot,status,finished_at) VALUES ('{}'::jsonb,'failed',?)",
        at(5, 1));
    sql.update(
        "INSERT INTO site_release(snapshot,status,finished_at) VALUES ('{}'::jsonb,'live',?)",
        at(1, 1));
  }

  @Test
  void ownerSeesEverything() throws Exception {
    provision("owner", "owner", false);
    provision("ed", "editor", false);
    sql.update("DELETE FROM audit_events");
    seed();
    var raw = call("GET", "/api/admin/insights?days=30", "owner", null);
    assertEquals(200, raw.statusCode());
    Files.writeString(Path.of("target/insights-example.json"), raw.body());
    var n = json.readTree(raw.body());

    assertEquals(30, n.at("/range/days").asInt());
    assertEquals(30, n.at("/series/inquiries").size());
    assertEquals(30, n.at("/series/replies").size());
    assertEquals(30, n.at("/series/resumeVisitors").size());
    assertEquals(30, n.at("/series/adminActions").size());

    var k = n.get("kpis");
    assertEquals(1, k.get("openInquiries").asInt());
    assertEquals(4, k.at("/inquiries/current").asInt()); // A, B, Archived, Dee
    assertEquals(1, k.at("/inquiries/previous").asInt()); // C
    assertEquals(3, k.at("/replies/current").asInt()); // failed reply excluded
    assertEquals(1, k.at("/replies/previous").asInt());
    assertEquals(4.5, k.get("medianReplyHours").asDouble(), 0.001); // median(6h, 3h)
    assertEquals(1, k.at("/resumeVisitors/current").asInt());
    assertEquals(2, k.at("/resumeVisitors/previous").asInt());
    assertEquals(2, k.get("pendingChanges").asInt());
    assertEquals("live", k.at("/lastRelease/status").asString());
    assertEquals(1, k.at("/deniedEvents/current").asInt());
    assertEquals(1, k.at("/deniedEvents/previous").asInt());
    assertEquals(2, k.get("teamMembers").asInt());

    // zero-filled series, oldest first, last point = today (UTC)
    var inq = n.at("/series/inquiries");
    assertEquals(n.at("/range/to").asString(), inq.get(29).get("date").asString());
    assertEquals(n.at("/range/from").asString(), inq.get(0).get("date").asString());
    int sum = 0;
    for (var p : inq) sum += p.get("count").asInt();
    assertEquals(4, sum);
    assertEquals(0, inq.get(29).get("count").asInt());
    assertEquals(2, n.at("/series/adminActions").get(28).get("count").asInt()); // 2 ok, denied excluded

    var recentInq = n.at("/recent/inquiries");
    assertEquals(4, recentInq.size()); // Dee, Bob, Jane, Old; archived excluded
    assertEquals("Dee", recentInq.get(0).get("name").asString());
    assertEquals(4, n.at("/recent/activity").size());
    assertEquals("owner", n.at("/recent/activity/0/actorName").asString());
    assertEquals("ok", n.at("/recent/activity/0/outcome").asString()); // newest by time
    assertEquals("denied", n.at("/recent/activity/3/outcome").asString()); // oldest last
  }

  @Test
  void editorWithoutPeopleOrAuditGetsOnlyPermittedFields() throws Exception {
    provision("owner", "owner", false);
    provision("ed", "editor", false);
    sql.update("DELETE FROM audit_events");
    seed();
    var raw = call("GET", "/api/admin/insights", "ed", null);
    assertEquals(200, raw.statusCode());
    var n = json.readTree(raw.body());
    assertEquals(30, n.at("/range/days").asInt()); // default
    var k = n.get("kpis");
    for (String f : List.of("openInquiries", "inquiries", "replies", "medianReplyHours", "pendingChanges", "lastRelease"))
      assertTrue(k.has(f), f);
    for (String f : List.of("resumeVisitors", "deniedEvents", "teamMembers"))
      assertFalse(k.has(f), f);
    assertTrue(n.at("/series").has("inquiries"));
    assertTrue(n.at("/series").has("replies"));
    assertFalse(n.at("/series").has("resumeVisitors"));
    assertFalse(n.at("/series").has("adminActions"));
    assertTrue(n.at("/recent").has("inquiries"));
    assertFalse(n.at("/recent").has("activity"));
    assertFalse(raw.body().contains("studio.save"));
  }

  @Test
  void neverLeaksContactDetailsOrMessages() throws Exception {
    provision("owner", "owner", false);
    seed();
    String body = call("GET", "/api/admin/insights", "owner", null).body();
    assertFalse(body.contains("example.com"));
    assertFalse(body.contains("5550001111"));
    assertFalse(body.contains("secret message"));
    assertFalse(body.contains("reply body"));
    var first = json.readTree(body).at("/recent/inquiries").get(0);
    assertEquals(Set.of("id", "name", "createdAt", "replied"), new HashSet<>(first.propertyNames()));
    assertEquals("Dee", first.get("name").asString());
    assertFalse(first.get("replied").asBoolean());
  }

  @Test
  void rangeAndPreviousPeriodFollowDays() throws Exception {
    provision("owner", "owner", false);
    sql.update("DELETE FROM audit_events");
    seed();
    var d7 = get("owner", "?days=7");
    assertEquals(7, d7.at("/series/inquiries").size());
    assertEquals(7, d7.at("/series/adminActions").size());
    assertEquals(4, d7.at("/kpis/inquiries/current").asInt());
    assertEquals(0, d7.at("/kpis/inquiries/previous").asInt());
    var d90 = get("owner", "?days=90");
    assertEquals(90, d90.at("/series/resumeVisitors").size());
    assertEquals(5, d90.at("/kpis/inquiries/current").asInt()); // C now inside range
    assertEquals(0, d90.at("/kpis/inquiries/previous").asInt());
    assertEquals(3.0, d90.at("/kpis/medianReplyHours").asDouble(), 0.001); // median(6h, 3h, 2h)
  }

  @Test
  void medianIsNullWithoutRepliesAndEmptyDataIsZeroFilled() throws Exception {
    provision("owner", "owner", false);
    sql.update("DELETE FROM audit_events");
    inquiry("Lonely", at(1, 1), false);
    var n = get("owner", "?days=7");
    assertTrue(n.at("/kpis").has("medianReplyHours"));
    assertTrue(n.at("/kpis/medianReplyHours").isNull());
    assertTrue(n.at("/kpis/lastRelease").isNull());
    assertEquals(0, n.at("/kpis/replies/current").asInt());
    for (var p : n.at("/series/replies")) assertEquals(0, p.get("count").asInt());
  }

  @Test
  void medianOfOddAndEvenCounts() throws Exception {
    provision("owner", "owner", false);
    sql.update("DELETE FROM audit_events");
    for (int h : new int[] {1, 2, 9}) {
      UUID i = inquiry("n" + h, at(2, 0), false);
      reply(i, at(2, h), "sent");
    }
    assertEquals(2.0, get("owner", "?days=7").at("/kpis/medianReplyHours").asDouble(), 0.001);
  }

  @Test
  void badDaysIs400() throws Exception {
    provision("owner", "owner", false);
    for (String q : List.of("?days=0", "?days=8", "?days=-7", "?days=abc", "?days=365", "?days="))
      assertEquals(400, call("GET", "/api/admin/insights" + q, "owner", null).statusCode(), q);
  }

  @Test
  void nonAdminIsForbidden() throws Exception {
    provision("owner", "owner", false);
    provision("plain", null, false); // account without an admin role
    assertEquals(403, call("GET", "/api/admin/insights", "plain", null).statusCode());
  }
}
