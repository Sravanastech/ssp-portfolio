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
  static final int PER_MINUTE = 60;

  private final TelemetryService service;
  private final ClientIp clientIp;
  private final RequestThrottle throttle =
      new RequestThrottle(PER_MINUTE, 10_000, System::nanoTime);
  /** Random per process, never persisted: client keys cannot be recomputed or linked later. */
  private final byte[] salt = new byte[16];

  public TelemetryController(TelemetryService service, ClientIp clientIp) {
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
    service.ingest(batch);
    return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).build();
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
