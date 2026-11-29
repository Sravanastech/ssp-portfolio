package com.sravanaparimi.profile.telemetry;

import com.sravanaparimi.profile.accounts.Authz;
import com.sravanaparimi.profile.accounts.Permission;
import java.util.Map;
import java.util.Set;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Site health: vitals and error aggregates. Read-only, requires audit.read. */
@RestController
@RequestMapping("/api/admin/health")
public class AdminHealthController {
  private static final Set<Integer> DAYS = Set.of(7, 28);

  private final Authz authz;
  private final HealthReport report;

  public AdminHealthController(Authz authz, HealthReport report) {
    this.authz = authz;
    this.report = report;
  }

  @GetMapping
  public ResponseEntity<Map<String, Object>> get(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String days) {
    authz.require(jwt, Permission.AUDIT_READ);
    int n;
    try {
      n = days == null ? 7 : Integer.parseInt(days);
    } catch (NumberFormatException e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 7 or 28");
    }
    if (!DAYS.contains(n))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 7 or 28");
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(report.compute(n));
  }
}
