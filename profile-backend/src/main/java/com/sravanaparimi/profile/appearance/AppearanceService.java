package com.sravanaparimi.profile.appearance;

import com.sravanaparimi.profile.accounts.Authz;
import com.sravanaparimi.profile.accounts.AuthzException;
import com.sravanaparimi.profile.accounts.Permission;
import com.sravanaparimi.profile.audit.AuditLog;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.json.JsonMapper;

@Service
public class AppearanceService {
  private final JdbcTemplate db;
  private final Authz authz;
  private final AuditLog audit;
  private final JsonMapper json;

  public AppearanceService(JdbcTemplate db, Authz authz, AuditLog audit, JsonMapper json) {
    this.db = db;
    this.authz = authz;
    this.audit = audit;
    this.json = json;
  }

  /** Empty until the owner first saves; the site then uses the settings bundled with its build. */
  public Optional<AppearanceSettings> current() {
    return db
        .query(
            "SELECT version, settings::text AS settings FROM site_appearance",
            (rs, n) ->
                json.readValue(rs.getString("settings"), AppearanceSettings.class)
                    .withVersion(rs.getLong("version")))
        .stream()
        .findFirst();
  }

  public Optional<AppearanceSettings> forAdmin(Jwt jwt) {
    authz.require(jwt, Permission.SETTINGS_MANAGE);
    return current();
  }

  /** Saves the whole document if `next.version` is still the stored one (0 = never saved). */
  @Transactional
  public AppearanceSettings save(Jwt jwt, AppearanceSettings next) {
    var actor = authz.require(jwt, Permission.SETTINGS_MANAGE);
    if (!next.entries().stream().allMatch(AppearanceSettings.Entry::consistent))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Check the schedule entries");
    String settings = json.writeValueAsString(next);
    long now = System.currentTimeMillis();
    long version = Math.max(now, next.version() + 1);
    int rows =
        next.version() == 0
            ? db.update(
                "INSERT INTO site_appearance(version,settings) VALUES (?,?::jsonb)"
                    + " ON CONFLICT DO NOTHING",
                version,
                settings)
            : db.update(
                "UPDATE site_appearance SET version=?, settings=?::jsonb, updated_at=now()"
                    + " WHERE version=?",
                version,
                settings,
                next.version());
    if (rows == 0)
      throw new AuthzException(
          HttpStatus.CONFLICT, "appearance_conflict", "The theme settings changed since you loaded them");
    audit.record(
        actor.accountId(),
        "appearance.save",
        "appearance",
        Map.of("defaultLook", next.defaultLook(), "entries", next.entries().size()));
    return next.withVersion(version);
  }
}
