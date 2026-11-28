package com.sravanaparimi.profile.studio;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class CallbackThrottleTest {
  @Test
  void thirtyFirstAttemptInAWindowIsRefused() {
    var throttle = new PublicReleaseController.CallbackThrottle(30);
    for (int i = 0; i < 30; i++) assertTrue(throttle.tryAcquire(), "attempt " + i);
    assertFalse(throttle.tryAcquire());
    assertFalse(throttle.tryAcquire());
  }
}
