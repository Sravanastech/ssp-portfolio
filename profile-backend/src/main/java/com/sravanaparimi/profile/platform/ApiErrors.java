package com.sravanaparimi.profile.platform;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiErrors {
  private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(ApiErrors.class);

  /** Handled exception name for the telemetry filter, which records every 5xx exactly once. */
  public static final String ERROR_ATTRIBUTE = "profile.telemetry.error-name";

  private static void note(HttpServletRequest request, Exception ex) {
    request.setAttribute(ERROR_ATTRIBUTE, ex.getClass().getSimpleName());
  }

  /**
   * Server faults that previously fell through to the container's 500: no detail leaked. Client-error exceptions keep Spring's own mapping.
   */
  @ExceptionHandler({
    org.springframework.dao.DataAccessException.class,
    IllegalStateException.class,
    NullPointerException.class,
    java.io.UncheckedIOException.class
  })
  ResponseEntity<ProblemDetail> unexpected(RuntimeException ex, HttpServletRequest request) {
    note(request, ex);
    LOG.error("Unhandled {} {}", request.getMethod(), request.getRequestURI(), ex);
    return ResponseEntity.status(500)
        .cacheControl(CacheControl.noStore())
        .body(ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Server error"));
  }

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<ProblemDetail> status(ResponseStatusException ex, HttpServletRequest request) {
    if (ex.getStatusCode().is5xxServerError()) note(request, ex);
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
