package com.sravanaparimi.profile.audit;

import com.sravanaparimi.profile.accounts.Authz;
import java.time.LocalDate;
import java.time.ZoneOffset;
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

/** Dashboard analytics. Any admin role may call; each field appears only with its permission. */
@RestController
@RequestMapping("/api/admin/insights")
public class AdminInsightsController {
  private static final Set<Integer> DAYS = Set.of(7, 30, 90);

  private final Authz authz;
  private final InsightsService insights;

  public AdminInsightsController(Authz authz, InsightsService insights) {
    this.authz = authz;
    this.insights = insights;
  }

  @GetMapping
  public ResponseEntity<Map<String, Object>> get(
      @AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String days) {
    var actor = authz.resolve(jwt);
    int n;
    try {
      n = days == null ? 30 : Integer.parseInt(days);
    } catch (NumberFormatException e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 7, 30 or 90");
    }
    if (!DAYS.contains(n))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "days must be 7, 30 or 90");
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(insights.compute(actor, n, LocalDate.now(ZoneOffset.UTC)));
  }
}
