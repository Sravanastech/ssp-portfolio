package com.sravanaparimi.profile.telemetry;

import com.sravanaparimi.profile.platform.ApiErrors;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * The single recorder of server errors: sees every 5xx under /api/** (and any exception escaping
 * the chain) and stores one server_error row. Never changes the response; failures are swallowed.
 */
@Configuration
class ServerErrorFilter {
  @Bean
  FilterRegistrationBean<OncePerRequestFilter> serverErrorRecorder(TelemetryService service) {
    var registration = new FilterRegistrationBean<OncePerRequestFilter>(new Recorder(service));
    registration.addUrlPatterns("/api/*");
    // Outside the security chain and the dispatcher, so it wraps everything under /api.
    registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 3);
    return registration;
  }

  static final class Recorder extends OncePerRequestFilter {
    private final TelemetryService service;

    Recorder(TelemetryService service) {
      this.service = service;
    }

    @Override
    protected void doFilterInternal(
        HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
      try {
        chain.doFilter(request, response);
      } catch (ServletException | IOException | RuntimeException | Error e) {
        record(request, simpleName(e));
        throw e;
      }
      if (response.getStatus() >= 500) {
        Object handled = request.getAttribute(ApiErrors.ERROR_ATTRIBUTE);
        record(request, handled instanceof String s && !s.isBlank() ? s : "HTTP_" + response.getStatus());
      }
    }

    private void record(HttpServletRequest request, String name) {
      try {
        service.recordServerError(name, request.getRequestURI());
      } catch (RuntimeException ignored) {
        // best effort
      }
    }

    /** Servlet wrappers hide the real exception one level down. */
    private static String simpleName(Throwable e) {
      Throwable t = e;
      if (t instanceof ServletException && t.getCause() != null) t = t.getCause();
      String n = t.getClass().getSimpleName();
      return n.isBlank() ? "Exception" : n;
    }
  }
}
