package com.sravanaparimi.profile.telemetry;

import com.sravanaparimi.profile.resumeaccess.ClientIp;
import com.sravanaparimi.profile.resumeaccess.RequestThrottle;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Public, unauthenticated, same-origin sink for Core Web Vitals and browser errors. */
@RestController
public class TelemetryController {
  static final int MAX_BODY_BYTES = 16 * 1024;
  static final int PER_MINUTE = 10;
  /** Events (not requests) stored per minute across all clients; protects the free DB quota. */
  static final int GLOBAL_EVENTS_PER_MINUTE = 600;
  private static final String GLOBAL_KEY = "all";

  private final TelemetryService service;
  private final ClientIp clientIp;
  private final RequestThrottle throttle;
  private final RequestThrottle global;
  /** Random per process, never persisted: client keys cannot be recomputed or linked later. */
  private final byte[] salt = new byte[16];

  @org.springframework.beans.factory.annotation.Autowired
  public TelemetryController(TelemetryService service, ClientIp clientIp) {
    this(service, clientIp, PER_MINUTE, GLOBAL_EVENTS_PER_MINUTE, System::nanoTime);
  }

  TelemetryController(
      TelemetryService service,
      ClientIp clientIp,
      int perClientPerMinute,
      int globalEventsPerMinute,
      java.util.function.LongSupplier nanos) {
    this.throttle = new RequestThrottle(perClientPerMinute, 10_000, nanos);
    this.global = new RequestThrottle(globalEventsPerMinute, 1, nanos);
    this.service = service;
    this.clientIp = clientIp;
    new SecureRandom().nextBytes(salt);
  }

  @PostMapping("/api/public/telemetry")
  public ResponseEntity<Void> accept(HttpServletRequest request) throws IOException {
    long wait = throttle.tryAcquire(key(request));
    if (wait > 0)
      return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
          .header(HttpHeaders.RETRY_AFTER, String.valueOf(wait))
          .cacheControl(CacheControl.noStore())
          .build();
    if (request.getContentLengthLong() > MAX_BODY_BYTES) throw tooLarge();
    byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
    if (body.length > MAX_BODY_BYTES) throw tooLarge();
    TelemetryParser.Batch batch;
    try {
      batch = TelemetryParser.parse(body);
    } catch (IllegalArgumentException e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Check the submitted fields");
    }
    service.ingest(withinGlobalBudget(batch));
    return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
  }

  /** Over budget: silently drop the remaining events (the caller still gets 202). */
  private TelemetryParser.Batch withinGlobalBudget(TelemetryParser.Batch batch) {
    var kept = new java.util.ArrayList<TelemetryParser.Event>();
    for (var e : batch.events()) {
      if (global.tryAcquire(GLOBAL_KEY) != 0) break;
      kept.add(e);
    }
    return new TelemetryParser.Batch(batch.release(), batch.device(), kept);
  }

  private String key(HttpServletRequest request) {
    try {
      var md = MessageDigest.getInstance("SHA-256");
      md.update(salt);
      md.update(ClientIp.bucketKey(clientIp.resolve(request)).getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(md.digest());
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  private static ResponseStatusException tooLarge() {
    return new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Payload too large");
  }
}
