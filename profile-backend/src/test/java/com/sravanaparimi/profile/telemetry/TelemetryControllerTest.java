package com.sravanaparimi.profile.telemetry;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.sravanaparimi.profile.resumeaccess.ClientIp;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;

class TelemetryControllerTest {
  static String body(int events) {
    String e = "{\"kind\":\"vital\",\"name\":\"LCP\",\"value\":1,\"rating\":\"good\",\"path\":\"/\"}";
    return "{\"events\":[" + String.join(",", java.util.Collections.nCopies(events, e)) + "]}";
  }

  static MockHttpServletRequest request(String ip, String body) {
    var r = new MockHttpServletRequest("POST", "/api/public/telemetry");
    r.setRemoteAddr(ip);
    r.setContent(body.getBytes(StandardCharsets.UTF_8));
    return r;
  }

  @Test
  void globalEventBudgetDropsExtraEventsButStillReturns202() throws Exception {
    var service = mock(TelemetryService.class);
    var ip = mock(ClientIp.class);
    when(ip.resolve(any())).thenAnswer(i -> ((MockHttpServletRequest) i.getArgument(0)).getRemoteAddr());
    long[] now = {0};
    var c = new TelemetryController(service, ip, 100, 5, () -> now[0]);

    assertEquals(202, c.accept(request("1.1.1.1", body(3))).getStatusCode().value());
    assertEquals(202, c.accept(request("2.2.2.2", body(4))).getStatusCode().value()); // only 2 left
    assertEquals(202, c.accept(request("3.3.3.3", body(4))).getStatusCode().value()); // none left

    var captor = ArgumentCaptor.forClass(TelemetryParser.Batch.class);
    verify(service, times(3)).ingest(captor.capture());
    List<Integer> sizes = new ArrayList<>();
    captor.getAllValues().forEach(b -> sizes.add(b.events().size()));
    assertEquals(List.of(3, 2, 0), sizes);

    now[0] = 61_000_000_000L; // a minute later the budget has refilled
    c.accept(request("4.4.4.4", body(4)));
    verify(service, times(4)).ingest(captor.capture());
    assertEquals(4, captor.getValue().events().size());
  }

  @Test
  void perClientLimitIsTenPerMinuteByDefault() throws Exception {
    var service = mock(TelemetryService.class);
    var ip = mock(ClientIp.class);
    when(ip.resolve(any())).thenReturn("9.9.9.9");
    var c = new TelemetryController(service, ip);
    int ok = 0;
    for (int i = 0; i < 15; i++)
      if (c.accept(request("9.9.9.9", body(1))).getStatusCode().value() == 202) ok++;
    assertEquals(10, ok);
  }
}
