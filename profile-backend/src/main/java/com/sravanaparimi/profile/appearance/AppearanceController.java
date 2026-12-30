package com.sravanaparimi.profile.appearance;

import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Optional;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
public class AppearanceController {
  private final AppearanceService service;

  public AppearanceController(AppearanceService service) {
    this.service = service;
  }

  /** Read by every visit, so the hosting CDN answers it for a minute; browsers always recheck. */
  @GetMapping("/api/appearance")
  public ResponseEntity<AppearanceSettings> get() {
    return respond(
        service.current(),
        CacheControl.maxAge(Duration.ZERO).cachePublic().sMaxAge(Duration.ofSeconds(60)));
  }

  @GetMapping("/api/admin/appearance")
  public ResponseEntity<AppearanceSettings> forAdmin(@AuthenticationPrincipal Jwt jwt) {
    return respond(service.forAdmin(jwt), CacheControl.noStore());
  }

  @PutMapping("/api/admin/appearance")
  public ResponseEntity<AppearanceSettings> save(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AppearanceSettings settings) {
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.save(jwt, settings));
  }

  private static ResponseEntity<AppearanceSettings> respond(
      Optional<AppearanceSettings> settings, CacheControl cache) {
    return settings
        .map(body -> ResponseEntity.ok().cacheControl(cache).body(body))
        .orElseGet(() -> ResponseEntity.noContent().cacheControl(cache).build());
  }
}
