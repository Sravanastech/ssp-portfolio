package com.sravanaparimi.profile.telemetry;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Test-only endpoints (authenticated by the security chain) that fail in specific ways. */
@RestController
class FaultController {
  static final class OddFailure extends RuntimeException {}

  @GetMapping("/api/_fault/odd")
  String odd() {
    throw new OddFailure();
  }

  @GetMapping("/api/_fault/handled")
  String handled() {
    throw new IllegalStateException("boom");
  }

  @GetMapping("/api/_fault/status")
  ResponseEntity<String> status() {
    return ResponseEntity.status(502).body("bad gateway");
  }

  @GetMapping("/api/_fault/client")
  String client() {
    throw new IllegalArgumentException("client");
  }
}
