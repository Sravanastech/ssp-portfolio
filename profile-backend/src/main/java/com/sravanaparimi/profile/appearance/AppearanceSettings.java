package com.sravanaparimi.profile.appearance;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;

/**
 * The theme settings document, in the same shape as profile-ui/src/looks/schedule.json. Look and
 * season ids are checked for form only: the site ignores ids its build does not know, so a new theme
 * needs no backend change.
 */
public record AppearanceSettings(
    @PositiveOrZero long version,
    @NotNull Boolean enabled,
    @NotNull @Pattern(regexp = ID) String defaultLook,
    @NotNull @Size(max = 50) List<@NotNull @Valid Entry> entries) {

  private static final String ID = "[a-z0-9][a-z0-9-]{0,39}";

  /** One date range, both days included. List order is priority. */
  @JsonInclude(JsonInclude.Include.NON_NULL)
  public record Entry(
      @NotNull @Pattern(regexp = ID) String id,
      @NotNull Boolean enabled,
      @NotNull LocalDate from,
      @NotNull LocalDate to,
      @Pattern(regexp = "yearly") String repeat,
      @Pattern(regexp = ID) String look,
      @Pattern(regexp = ID) String season) {

    /** A yearly range may cross New Year; a one-time range may not run backwards. */
    boolean consistent() {
      return (look != null || season != null) && (repeat != null || !to.isBefore(from));
    }
  }

  AppearanceSettings withVersion(long next) {
    return new AppearanceSettings(next, enabled, defaultLook, entries);
  }
}
