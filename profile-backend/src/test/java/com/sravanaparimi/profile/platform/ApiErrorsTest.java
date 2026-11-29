package com.sravanaparimi.profile.platform;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Objects;
import org.junit.jupiter.api.Test;

class ApiErrorsTest {
  @Test
  void integrityViolationsAreAConflictProblem() {
    var response = new ApiErrors(null).conflict();
    assertEquals(409, response.getStatusCode().value());
    var properties = Objects.requireNonNull(Objects.requireNonNull(response.getBody()).getProperties());
    assertEquals("conflict", properties.get("code"));
  }
}
