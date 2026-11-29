package com.sravanaparimi.profile.platform;

import com.sravanaparimi.profile.telemetry.TelemetryService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {
  private final TelemetryService telemetry;

  public ApiErrors(TelemetryService telemetry) {
    this.telemetry = telemetry;
  }

  /** Records a 5xx for the admin Site health page. Never throws; never affects the response. */
  private void record(HttpServletRequest request, Exception ex) {
    try {
      if (telemetry != null)
        telemetry.recordServerError(ex.getClass().getSimpleName(), request.getRequestURI());
    } catch (RuntimeException ignored) {
      // telemetry is best effort
    }
  }

  /**
   * Server faults that previously fell through to the container's 500: recorded for the Site health
   * page, no detail leaked. Client-error exceptions keep Spring's own mapping.
   */
  @ExceptionHandler({
    org.springframework.dao.DataAccessException.class,
    IllegalStateException.class,
    NullPointerException.class,
    java.io.UncheckedIOException.class
  })
  ResponseEntity<ProblemDetail> unexpected(RuntimeException ex, HttpServletRequest request) {
    record(request, ex);
    return ResponseEntity.status(500)
        .cacheControl(CacheControl.noStore())
        .body(ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Server error"));
  }

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<ProblemDetail> status(ResponseStatusException ex, HttpServletRequest request) {
    if (ex.getStatusCode().is5xxServerError()) record(request, ex);
    var p =
        ProblemDetail.forStatusAndDetail(
            ex.getStatusCode(), ex.getReason() == null ? "Request rejected" : ex.getReason());
    if (ex instanceof com.sravanaparimi.profile.accounts.AuthzException a)
      p.setProperty("code", a.code());
    return ResponseEntity.status(ex.getStatusCode()).cacheControl(CacheControl.noStore()).body(p);
  }

  @ExceptionHandler(com.sravanaparimi.profile.studio.StudioException.class)
  ResponseEntity<ProblemDetail> studio(com.sravanaparimi.profile.studio.StudioException ex) {
    var p = ProblemDetail.forStatusAndDetail(ex.getStatusCode(), ex.getReason());
    p.setProperty("code", ex.code());
    ex.extra().forEach(p::setProperty);
    return ResponseEntity.status(ex.getStatusCode()).cacheControl(CacheControl.noStore()).body(p);
  }

  @ExceptionHandler({
    MethodArgumentNotValidException.class,
    HttpMessageNotReadableException.class,
    IllegalArgumentException.class
  })
  ResponseEntity<ProblemDetail> invalid(Exception ex) {
    return ResponseEntity.badRequest()
        .cacheControl(CacheControl.noStore())
        .body(
            ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Check the submitted fields"));
  }

  /** Unique/FK races (concurrent creates, double submits) are a client conflict, not a 500. */
  @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
  ResponseEntity<ProblemDetail> conflict() {
    var p = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "The request conflicts with current data");
    p.setProperty("code", "conflict");
    return ResponseEntity.status(HttpStatus.CONFLICT).cacheControl(CacheControl.noStore()).body(p);
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  ResponseEntity<ProblemDetail> tooLarge() {
    return ResponseEntity.status(413)
        .cacheControl(CacheControl.noStore())
        .body(ProblemDetail.forStatus(413));
  }
}
