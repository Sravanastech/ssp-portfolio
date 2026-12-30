package com.sravanaparimi.profile;

import static org.junit.jupiter.api.Assertions.*;

import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.*;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.*;
import com.sravanaparimi.profile.studio.ReleaseTokens;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.net.http.*;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Production-hardening coverage: authorization denials for every admin surface, inbox archive,
 * reply idempotency, owner protection, public body limits, callback throttling, alert retries.
 */
class HardeningIntegrationTest {
  @SuppressWarnings("resource") // stopped in @AfterAll
  static PostgreSQLContainer db =
      new PostgreSQLContainer("postgres:17.11-alpine").withDatabaseName("test_hardening");

  static final String CALLBACK_SECRET = "hardening-callback-secret-0123456789";
  static ConfigurableApplicationContext app;
  static HttpServer jwks;
  static RSAKey key;
  static String base, issuer;
  static JdbcTemplate sql;
  static Path media;
  static final JsonMapper json = JsonMapper.builder().build();

  @BeforeAll
  static void start() throws Exception {
    db.start();
    media = Files.createTempDirectory("hardening-media");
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
            "logging.level.root", "WARN"));
    app =
        spring.run(
            "--server.port=0",
            "--profile.media.root=" + media,
            "--profile.auth.issuer=" + issuer,
            "--profile.auth.audience=test-api",
            "--profile.admin.owner-sub=ownersub",
            "--profile.github.callback-secret=" + CALLBACK_SECRET);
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
    sql.update("DELETE FROM inquiry_replies");
    sql.update("DELETE FROM outbox");
    sql.update("DELETE FROM inquiries");
    sql.update("DELETE FROM contact_limits");
    sql.update("DELETE FROM audit_events");
    sql.update("DELETE FROM invites");
    sql.update("DELETE FROM accounts WHERE subject IN ('ownersub', 'plain2', 'ed', 'plain')");
    provision("owner", "owner", false);
    provision("ed", "editor", false);
    call("POST", "/api/me", "plain", "{}");
  }

  // ---- helpers ----------------------------------------------------------------------------

  static String token(String subject, boolean mfa) throws Exception {
    var claims =
        new JWTClaimsSet.Builder()
            .issuer(issuer)
            .subject(subject)
            .audience("test-api")
            .issueTime(new Date())
            .expirationTime(Date.from(Instant.now().plusSeconds(300)));
    if (mfa) claims.claim("amr", List.of("mfa"));
    var jwt =
        new SignedJWT(
            new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test").build(), claims.build());
    jwt.sign(new RSASSASigner(key));
    return jwt.serialize();
  }

  static HttpResponse<String> call(String method, String path, String subject, String body)
      throws Exception {
    return call(method, path, subject, body, Map.of());
  }

  static HttpResponse<String> call(
      String method, String path, String subject, String body, Map<String, String> headers)
      throws Exception {
    var b = HttpRequest.newBuilder(URI.create(base + path)).header("Content-Type", "application/json");
    if (subject != null) b.header("Authorization", "Bearer " + token(subject, true));
    headers.forEach(b::header);
    b.method(
        method,
        body == null
            ? HttpRequest.BodyPublishers.noBody()
            : HttpRequest.BodyPublishers.ofString(body));
    return HttpClient.newHttpClient().send(b.build(), HttpResponse.BodyHandlers.ofString());
  }

  static void provision(String subject, String role, boolean canPublish) throws Exception {
    int s = call("POST", "/api/me", subject, "{\"firstName\":\"" + subject + "\"}").statusCode();
    assertTrue(s == 200 || s == 201, "provision " + subject + " -> " + s);
    sql.update(
        "UPDATE accounts SET role=?, can_publish=? WHERE subject=?", role, canPublish, subject);
  }

  static UUID inquiry(String email, String outboxStatus, String availableAt) {
    UUID id = UUID.randomUUID();
    sql.update(
        "INSERT INTO inquiries(id,idempotency_key,payload_hash,name,email,message)"
            + " VALUES (?,?,'h','Visitor',?,'Hello there, please reply')",
        id,
        id.toString(),
        email);
    sql.update(
        "INSERT INTO outbox(id,inquiry_id,status,available_at) VALUES (?,?,?,"
            + availableAt
            + ")",
        UUID.randomUUID(),
        id,
        outboxStatus);
    return id;
  }

  static UUID inquiry(String email) {
    return inquiry(email, "sent", "now()");
  }

  static String code(HttpResponse<String> r) {
    return json.readTree(r.body()).get("code").asString();
  }

  // ---- inbox ------------------------------------------------------------------------------

  @Test
  void inboxEndpointsRejectAnonymousAndPlainAccounts() throws Exception {
    UUID id = inquiry("v@example.com");
    String replyBody = "{\"body\":\"hi\"}";
    for (String subject : new String[] {null, "plain"}) {
      int expected = subject == null ? 401 : 403;
      String who = String.valueOf(subject);
      assertEquals(expected, call("GET", "/api/admin/inquiries", subject, null).statusCode(), who);
      assertEquals(
          expected,
          call("PATCH", "/api/admin/inquiries/" + id + "/archive", subject, null).statusCode(),
          who);
      assertEquals(
          expected,
          call("GET", "/api/admin/inquiries/" + id + "/replies", subject, null).statusCode(),
          who);
      assertEquals(
          expected,
          call("POST", "/api/admin/inquiries/" + id + "/replies", subject, replyBody).statusCode(),
          who);
    }
    assertFalse(sql.queryForObject("SELECT archived FROM inquiries WHERE id=?", Boolean.class, id));
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM inquiry_replies", Integer.class));
    // An editor without can_publish may manage the inbox but not reply.
    assertEquals(200, call("GET", "/api/admin/inquiries", "ed", null).statusCode());
    assertEquals(
        403,
        call("POST", "/api/admin/inquiries/" + id + "/replies", "ed", replyBody).statusCode());
  }

  @Test
  void archiveHidesFromOpenWorkAuditsIsIdempotentAndUnknownIs404() throws Exception {
    UUID id = inquiry("v@example.com");
    String path = "/api/admin/inquiries/" + id + "/archive";
    assertEquals(204, call("PATCH", path, "owner", null).statusCode());
    assertTrue(sql.queryForObject("SELECT archived FROM inquiries WHERE id=?", Boolean.class, id));
    assertEquals(
        1,
        sql.queryForObject(
            "SELECT count(*) FROM audit_events WHERE action='inquiry.archive' AND resource=?",
            Integer.class,
            id.toString()));
    assertEquals(204, call("PATCH", path, "ed", null).statusCode(), "idempotent, editors may manage");
    assertEquals(
        404,
        call("PATCH", "/api/admin/inquiries/" + UUID.randomUUID() + "/archive", "owner", null)
            .statusCode());
    var summary = json.readTree(call("GET", "/api/admin/summary", "owner", null).body());
    assertEquals(0, summary.get("openInquiries").asInt());
  }

  @Test
  void inboxListsAlertStatusAndRetriesDueAlertsOpportunistically() throws Exception {
    UUID due = inquiry("a@example.com", "pending", "now() - interval '1 minute'");
    UUID later = inquiry("b@example.com", "pending", "now() + interval '1 hour'");
    UUID failed = inquiry("c@example.com", "failed", "now()");
    UUID sent = inquiry("d@example.com", "sent", "now()");
    JsonNode list = json.readTree(call("GET", "/api/admin/inquiries", "owner", null).body());
    Map<String, String> alert = new HashMap<>();
    for (JsonNode row : list) alert.put(row.get("id").asString(), row.get("alert").asString());
    assertEquals("sent", alert.get(due.toString()), "due pending alert is retried by the list call");
    assertEquals("pending", alert.get(later.toString()));
    assertEquals("failed", alert.get(failed.toString()));
    assertEquals("sent", alert.get(sent.toString()));
    assertEquals(
        "sent",
        sql.queryForObject(
            "SELECT status FROM outbox WHERE inquiry_id=?", String.class, due));
  }

  @Test
  void replyWithTheSameIdempotencyKeyReturnsTheOriginalWithoutResending() throws Exception {
    UUID id = inquiry("visitor@example.com");
    String path = "/api/admin/inquiries/" + id + "/replies";
    String key = "reply-key-" + UUID.randomUUID();
    var first = call("POST", path, "owner", "{\"body\":\"Thanks\"}", Map.of("Idempotency-Key", key));
    assertEquals(201, first.statusCode(), first.body());
    var again =
        call("POST", path, "owner", "{\"body\":\"Thanks\"}", Map.of("Idempotency-Key", key));
    assertEquals(201, again.statusCode(), again.body());
    assertEquals(json.readTree(first.body()).get("id"), json.readTree(again.body()).get("id"));
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM inquiry_replies", Integer.class));
    var other =
        call(
            "POST",
            path,
            "owner",
            "{\"body\":\"Thanks\"}",
            Map.of("Idempotency-Key", "reply-key-" + UUID.randomUUID()));
    assertEquals(201, other.statusCode());
    assertEquals(2, sql.queryForObject("SELECT count(*) FROM inquiry_replies", Integer.class));
    assertEquals(
        400,
        call("POST", path, "owner", "{\"body\":\"Thanks\"}", Map.of("Idempotency-Key", "short"))
            .statusCode());
  }

  @Test
  void failedReplyReplaysAsFailureAndAStuckOneAsInProgress() throws Exception {
    UUID id = inquiry("bad address@example.com"); // rejected by the gateway recipient check
    String path = "/api/admin/inquiries/" + id + "/replies";
    String key = "reply-key-" + UUID.randomUUID();
    var first = call("POST", path, "owner", "{\"body\":\"x\"}", Map.of("Idempotency-Key", key));
    assertEquals(502, first.statusCode());
    var again = call("POST", path, "owner", "{\"body\":\"x\"}", Map.of("Idempotency-Key", key));
    assertEquals(502, again.statusCode());
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM inquiry_replies", Integer.class));

    sql.update("UPDATE inquiry_replies SET status='sending'");
    var inProgress =
        call("POST", path, "owner", "{\"body\":\"x\"}", Map.of("Idempotency-Key", key));
    assertEquals(409, inProgress.statusCode());
    assertEquals("reply_in_progress", code(inProgress));
  }

  // ---- appearance -------------------------------------------------------------------------

  static String appearance(long version, String look, String entries) {
    return "{\"version\":%d,\"enabled\":true,\"defaultLook\":\"%s\",\"entries\":[%s]}"
        .formatted(version, look, entries);
  }

  static final String SNOW =
      "{\"id\":\"winter\",\"enabled\":true,\"from\":\"2026-12-01\",\"to\":\"2027-02-28\","
          + "\"repeat\":\"yearly\",\"season\":\"snow\"}";

  @Test
  void ownerSavesAppearanceAndThePublicReadServesItCacheably() throws Exception {
    sql.update("DELETE FROM site_appearance");
    assertEquals(204, call("GET", "/api/appearance", null, null).statusCode(), "nothing saved yet");
    assertEquals(204, call("GET", "/api/admin/appearance", "owner", null).statusCode());

    var saved = call("PUT", "/api/admin/appearance", "owner", appearance(0, "transit", SNOW));
    assertEquals(200, saved.statusCode(), saved.body());
    long version = json.readTree(saved.body()).get("version").asLong();
    assertTrue(version > 0);

    var open = call("GET", "/api/appearance", null, null);
    assertEquals(200, open.statusCode());
    assertEquals(saved.body(), open.body());
    var node = json.readTree(open.body());
    assertEquals("transit", node.get("defaultLook").asString());
    assertEquals("2026-12-01", node.get("entries").get(0).get("from").asString());
    assertFalse(node.get("entries").get(0).has("look"), "absent fields stay absent");
    String cache = open.headers().firstValue("Cache-Control").orElse("");
    assertTrue(cache.contains("s-maxage=60") && cache.contains("public"), cache);

    var next = call("PUT", "/api/admin/appearance", "owner", appearance(version, "boxes", ""));
    assertEquals(200, next.statusCode(), next.body());
    assertTrue(json.readTree(next.body()).get("version").asLong() > version);
    assertEquals(
        2,
        sql.queryForObject(
            "SELECT count(*) FROM audit_events WHERE action='appearance.save'", Integer.class));
  }

  @Test
  void aStaleAppearanceSaveConflictsAndChangesNothing() throws Exception {
    sql.update("DELETE FROM site_appearance");
    assertEquals(
        200,
        call("PUT", "/api/admin/appearance", "owner", appearance(0, "transit", "")).statusCode());
    for (long stale : new long[] {0, 1}) {
      var r = call("PUT", "/api/admin/appearance", "owner", appearance(stale, "boxes", ""));
      assertEquals(409, r.statusCode());
      assertEquals("appearance_conflict", code(r));
    }
    assertEquals(
        "transit",
        json.readTree(call("GET", "/api/appearance", null, null).body())
            .get("defaultLook")
            .asString());
  }

  @Test
  void onlyTheOwnerMayReadOrChangeAppearanceSettings() throws Exception {
    sql.update("DELETE FROM site_appearance");
    String body = appearance(0, "transit", "");
    for (String method : new String[] {"GET", "PUT"}) {
      String payload = method.equals("PUT") ? body : null;
      assertEquals(401, call(method, "/api/admin/appearance", null, payload).statusCode());
      for (String subject : new String[] {"ed", "plain"})
        assertEquals(
            403, call(method, "/api/admin/appearance", subject, payload).statusCode(), subject);
    }
    assertEquals(401, call("PUT", "/api/appearance", null, body).statusCode());
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM site_appearance", Integer.class));
  }

  @Test
  void invalidAppearanceSettingsAreRejected() throws Exception {
    sql.update("DELETE FROM site_appearance");
    String[] bad = {
      appearance(0, "Bad Look!", ""),
      appearance(0, "transit", SNOW.replace("2026-12-01", "2026-02-30")),
      appearance(0, "transit", SNOW.replace("yearly", "weekly")),
      appearance(0, "transit", SNOW.replace("\"season\":\"snow\"", "\"season\":null")),
      appearance(
          0, "transit", SNOW.replace(",\"repeat\":\"yearly\"", "").replace("2027-02-28", "2026-01-01")),
      appearance(0, "transit", String.join(",", Collections.nCopies(51, SNOW))),
      "{\"version\":0}",
    };
    for (String body : bad)
      assertEquals(400, call("PUT", "/api/admin/appearance", "owner", body).statusCode(), body);
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM site_appearance", Integer.class));
  }

  // ---- team -------------------------------------------------------------------------------

  @Test
  void teamEndpointsRejectAnonymousEditorAndPlain() throws Exception {
    UUID edId =
        sql.queryForObject("SELECT id FROM accounts WHERE subject='ed'", UUID.class);
    sql.update(
        "INSERT INTO invites(id,email,token_hash,created_by,expires_at) VALUES"
            + " (?,'open@example.com',?,?,now()+interval '7 days')",
        UUID.randomUUID(),
        new byte[] {9},
        sql.queryForObject("SELECT id FROM accounts WHERE subject='owner'", UUID.class));
    UUID inviteId = sql.queryForObject("SELECT id FROM invites", UUID.class);
    String[][] calls = {
      {"GET", "/api/admin/team", null},
      {"POST", "/api/admin/team/invites", "{\"email\":\"new@example.com\",\"canPublish\":true}"},
      {"PATCH", "/api/admin/team/" + edId, "{\"canPublish\":true}"},
      {"DELETE", "/api/admin/team/" + edId, null},
      {"DELETE", "/api/admin/team/invites/" + inviteId, null},
    };
    for (String[] c : calls) {
      assertEquals(401, call(c[0], c[1], null, c[2]).statusCode(), "anon " + c[0] + " " + c[1]);
      for (String subject : new String[] {"ed", "plain"}) {
        var r = call(c[0], c[1], subject, c[2]);
        assertEquals(403, r.statusCode(), subject + " " + c[0] + " " + c[1]);
        assertEquals("forbidden", code(r));
      }
    }
    assertFalse(
        sql.queryForObject("SELECT can_publish FROM accounts WHERE id=?", Boolean.class, edId));
    assertEquals(
        "editor", sql.queryForObject("SELECT role FROM accounts WHERE id=?", String.class, edId));
    assertEquals(1, sql.queryForObject("SELECT count(*) FROM invites", Integer.class));
    assertNull(sql.queryForObject("SELECT revoked_at FROM invites WHERE id=?", Object.class, inviteId));
  }

  // ---- studio and releases ----------------------------------------------------------------

  @Test
  void studioAndReleaseEndpointsRejectAnonymousAndPlainEditorsCannotPublish() throws Exception {
    String block = UUID.randomUUID().toString();
    String[][] calls = {
      {"GET", "/api/admin/studio", null},
      {"POST", "/api/admin/studio/save", "{\"changes\":[{\"id\":\"" + block + "\",\"delete\":true}]}"},
      {"POST", "/api/admin/studio/discard", "{\"ids\":[\"" + block + "\"]}"},
      {"GET", "/api/admin/studio/blocks/" + block + "/history", null},
      {"POST", "/api/admin/studio/blocks/" + block + "/restore/1", null},
      {"GET", "/api/admin/studio/preview", null},
      {"GET", "/api/admin/releases", null},
      {"POST", "/api/admin/releases", "{}"},
      {"POST", "/api/admin/releases/1/rollback", null},
    };
    for (String[] c : calls) {
      assertEquals(401, call(c[0], c[1], null, c[2]).statusCode(), "anon " + c[0] + " " + c[1]);
      var r = call(c[0], c[1], "plain", c[2]);
      assertEquals(403, r.statusCode(), "plain " + c[0] + " " + c[1]);
      assertEquals("forbidden", code(r));
    }
    int releases = sql.queryForObject("SELECT count(*) FROM site_release", Integer.class);
    for (String[] c : new String[][] {calls[7], calls[8]}) {
      var r = call(c[0], c[1], "ed", c[2]);
      assertEquals(403, r.statusCode(), "editor without can_publish " + c[0] + " " + c[1]);
    }
    assertEquals(releases, sql.queryForObject("SELECT count(*) FROM site_release", Integer.class));
    assertEquals(
        2,
        sql.queryForObject(
            "SELECT count(*) FROM audit_events WHERE outcome='denied' AND actor ="
                + " (SELECT id FROM accounts WHERE subject='ed')",
            Integer.class));
  }

  // ---- insights, summary, me --------------------------------------------------------------

  @Test
  void insightsSummaryAndMeRequireAuthenticationAnAdminRoleAndMfa() throws Exception {
    for (String path : new String[] {"/api/admin/insights", "/api/admin/summary", "/api/admin/me"}) {
      assertEquals(401, call("GET", path, null, null).statusCode(), "anon " + path);
      assertEquals(403, call("GET", path, "plain", null).statusCode(), "plain " + path);
      assertEquals(200, call("GET", path, "ed", null).statusCode(), "editor " + path);
      var noMfa =
          HttpClient.newHttpClient()
              .send(
                  HttpRequest.newBuilder(URI.create(base + path))
                      .header("Authorization", "Bearer " + token("owner", false))
                      .GET()
                      .build(),
                  HttpResponse.BodyHandlers.ofString());
      assertEquals(403, noMfa.statusCode(), "no mfa " + path);
      assertEquals("mfa_required", code(noMfa));
    }
  }

  // ---- DELETE /api/me ---------------------------------------------------------------------

  @Test
  void ownersCannotDeleteTheirAccountOthersCan() throws Exception {
    var byRole = call("DELETE", "/api/me", "owner", null);
    assertEquals(409, byRole.statusCode());
    assertEquals("owner_protected", code(byRole));
    assertNull(
        sql.queryForObject("SELECT deleted_at FROM accounts WHERE subject='owner'", Object.class));
    assertEquals(
        "owner", sql.queryForObject("SELECT role FROM accounts WHERE subject='owner'", String.class));

    call("POST", "/api/me", "ownersub", "{}"); // break-glass owner has no DB role
    var bySub = call("DELETE", "/api/me", "ownersub", null);
    assertEquals(409, bySub.statusCode());
    assertEquals("owner_protected", code(bySub));
    assertNull(
        sql.queryForObject(
            "SELECT deleted_at FROM accounts WHERE subject='ownersub'", Object.class));

    call("POST", "/api/me", "plain2", "{}");
    assertEquals(204, call("DELETE", "/api/me", "plain2", null).statusCode());
    assertEquals(204, call("DELETE", "/api/me", "ed", null).statusCode());
  }

  // ---- public endpoints -------------------------------------------------------------------

  @Test
  void contactBodiesOverTheLimitAreRejectedBeforeAnyCheck() throws Exception {
    String huge =
        "{\"name\":\"x\",\"message\":\""
            + "a".repeat(20 * 1024)
            + "\",\"turnstileToken\":\"ok\"}";
    var r = call("POST", "/api/contact", null, huge, Map.of("Idempotency-Key", "k".repeat(20)));
    assertEquals(400, r.statusCode());
    assertEquals("invalid_request", code(r));
    assertEquals(0, sql.queryForObject("SELECT count(*) FROM inquiries", Integer.class));
  }

  @Test
  void releaseCallbackBodiesOverTheLimitAreRejected() throws Exception {
    String huge = "{\"status\":\"live\",\"runUrl\":\"https://github.com/" + "a".repeat(8192) + "\"}";
    var r = call("POST", "/api/public/releases/1/status", null, huge);
    assertEquals(400, r.statusCode());
    assertEquals("invalid_request", code(r));
  }

  @Test
  void contactRateLimitTreatsAnIpv6SlashSixtyFourAsOneClient() throws Exception {
    // Without a Turnstile secret the test profile verifier cannot be used directly, so exercise the
    // service path the controller uses: distinct addresses inside one /64 must share one bucket.
    var service = app.getBean(com.sravanaparimi.profile.inquiries.InquiryService.class);
    for (int i = 0; i < 5; i++)
      service.accept(
          "contact-key-" + "0".repeat(10) + i,
          new com.sravanaparimi.profile.inquiries.InquiryService.Contact(
              "Name " + i, "v@example.com", null, "A message long enough " + i, null),
          "2001:db8:1:2::" + Integer.toHexString(i + 1));
    var ex =
        assertThrows(
            com.sravanaparimi.profile.inquiries.ContactException.class,
            () ->
                service.accept(
                    "contact-key-" + "0".repeat(10) + "9",
                    new com.sravanaparimi.profile.inquiries.InquiryService.Contact(
                        "Name 9", "v@example.com", null, "A message long enough 9", null),
                    "2001:db8:1:2:ffff:ffff:ffff:ffff"));
    assertEquals(429, ex.getStatusCode().value());
    // A different /64 is a different client.
    assertDoesNotThrow(
        () ->
            service.accept(
                "contact-key-" + "0".repeat(10) + "8",
                new com.sravanaparimi.profile.inquiries.InquiryService.Contact(
                    "Name 8", "v@example.com", null, "A message long enough 8", null),
                "2001:db8:1:3::1"));
  }

  @Test
  void callbackThrottleAnswers429AfterThirtyBadTokensButValidTokensStillPass() throws Exception {
    // Burn the shared window (other tests in this class never send bad callback credentials).
    int limited = 0;
    for (int i = 0; i < 33; i++) {
      int status = call("GET", "/api/public/releases/1", null, null).statusCode();
      assertTrue(status == 401 || status == 429, "status " + status);
      if (status == 429) limited++;
    }
    assertEquals(3, limited, "attempts 31..33 are throttled, the first 30 are plain 401s");

    var tokens = app.getBean(ReleaseTokens.class);
    long exp = tokens.newExpiry();
    var valid =
        call(
            "POST",
            "/api/public/releases/999999/status",
            null,
            "{\"status\":\"live\"}",
            Map.of(
                "X-Release-Token", tokens.sign(999999, exp),
                "X-Release-Expires", Long.toString(exp)));
    assertEquals(404, valid.statusCode(), "a valid token passes the guard even when throttled");
  }
}
