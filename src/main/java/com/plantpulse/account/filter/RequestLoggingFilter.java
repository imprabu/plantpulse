package com.plantpulse.account.filter;

import java.io.IOException;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import com.plantpulse.account.util.LoggingUtils;

import org.slf4j.MDC;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Request logging filter to capture request/response details for better error traceability.
 * Logs all HTTP requests and responses with timing and status information.
 */
@Component
@Order(1)
public class RequestLoggingFilter implements Filter {

    private static final Logger logger = LoggerFactory.getLogger(RequestLoggingFilter.class);

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        
        if (!(request instanceof HttpServletRequest) || !(response instanceof HttpServletResponse)) {
            chain.doFilter(request, response);
            return;
        }

        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        // Generate request ID if not present
        String requestId = httpRequest.getHeader("X-Request-ID");
        if (requestId == null) {
            requestId = UUID.randomUUID().toString();
        }

        // Set request ID in response headers and request attribute for downstream interceptors
        httpResponse.setHeader("X-Request-ID", requestId);
        httpRequest.setAttribute("requestId", requestId);

        // Add request ID to MDC (domain and accountId will be set by TenantFilter)
        LoggingUtils.addRequestContext(requestId);

        long startTime = System.currentTimeMillis();

        try {
            // Log request start
            if (logger.isDebugEnabled()) {
                LoggingUtils.debug(logger, "Request started: {} {} from {}",
                    httpRequest.getMethod(),
                    httpRequest.getRequestURI(),
                    httpRequest.getRemoteAddr());
            }

            chain.doFilter(request, response);

            // Restore tenant/request context in case an inner interceptor cleared tracing keys only
            LoggingUtils.addRequestContext(requestId);
            Object accountId = httpRequest.getAttribute("accountId");
            Object domain = httpRequest.getAttribute("domain");
            if (accountId != null) {
                MDC.put("accountId", accountId.toString());
            }
            if (domain != null) {
                MDC.put("domain", domain.toString());
            }

            // Log completion. Put statusCode in MDC so JsonLayout / log trace filters can
            // find 4xx/5xx (RequestTracingInterceptor may already have set it).
            long duration = System.currentTimeMillis() - startTime;
            int status = httpResponse.getStatus();
            MDC.put("statusCode", String.valueOf(status));
            MDC.put("duration", String.valueOf(duration));
            MDC.put("method", httpRequest.getMethod());
            MDC.put("uri", httpRequest.getRequestURI());
            if (status >= 500) {
                LoggingUtils.error(logger,
                    "HTTP_REQUEST 5xx method={} uri={} statusCode={} duration={}ms",
                    httpRequest.getMethod(), httpRequest.getRequestURI(), status, duration);
                LoggingUtils.logBusinessOperation(logger, "HTTP_REQUEST", "ERROR",
                    "method", httpRequest.getMethod(),
                    "uri", httpRequest.getRequestURI(),
                    "status", status,
                    "statusCode", status,
                    "duration", duration + "ms",
                    "userAgent", httpRequest.getHeader("User-Agent"),
                    "remoteAddr", httpRequest.getRemoteAddr());
            } else if (status >= 400) {
                LoggingUtils.logBusinessOperation(logger, "HTTP_REQUEST", "ERROR",
                    "method", httpRequest.getMethod(),
                    "uri", httpRequest.getRequestURI(),
                    "status", status,
                    "statusCode", status,
                    "duration", duration + "ms",
                    "userAgent", httpRequest.getHeader("User-Agent"),
                    "remoteAddr", httpRequest.getRemoteAddr());
            } else {
                LoggingUtils.logBusinessOperation(logger, "HTTP_REQUEST", "SUCCESS",
                    "method", httpRequest.getMethod(),
                    "uri", httpRequest.getRequestURI(),
                    "status", status,
                    "statusCode", status,
                    "duration", duration + "ms");
            }

        } catch (Exception e) {
            // Log request failure (MDC values set by TenantFilter will be used)
            long duration = System.currentTimeMillis() - startTime;
            LoggingUtils.addRequestContext(requestId);
            Object accountId = httpRequest.getAttribute("accountId");
            Object domain = httpRequest.getAttribute("domain");
            if (accountId != null) {
                MDC.put("accountId", accountId.toString());
            }
            if (domain != null) {
                MDC.put("domain", domain.toString());
            }
            // Unhandled throw before Spring maps to 500 — still emit statusCode for trace filters
            MDC.put("statusCode", "500");
            MDC.put("duration", String.valueOf(duration));
            MDC.put("method", httpRequest.getMethod());
            MDC.put("uri", httpRequest.getRequestURI());
            LoggingUtils.error(logger, "Request failed: {} {} - {}",
                httpRequest.getMethod(), httpRequest.getRequestURI(), e.getMessage(), e);

            LoggingUtils.logBusinessOperation(logger, "HTTP_REQUEST", "ERROR",
                "method", httpRequest.getMethod(),
                "uri", httpRequest.getRequestURI(),
                "status", 500,
                "statusCode", 500,
                "duration", duration + "ms",
                "error", e.getClass().getSimpleName(),
                "errorMessage", e.getMessage());

            throw e;
        } finally {
            // Own the request lifecycle: clear all MDC after completion log
            MDC.clear();
        }
    }

}
