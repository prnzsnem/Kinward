package com.kinward;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

/** Single-process development limiter; replace with shared enforcement before scaling. */
@Component
class AuthRateLimiter {
    private record Window(long end, int count) {}
    private final Map<String, Window> windows = new HashMap<>();
    private final int limit;
    AuthRateLimiter(@Value("${app.auth-rate-limit}") int limit) { this.limit = limit; }
    synchronized void check(String address) {
        long now = Instant.now().getEpochSecond();
        windows.entrySet().removeIf(e -> e.getValue().end <= now);
        var previous = windows.get(address);
        if ((previous != null && previous.count >= limit) || (previous == null && windows.size() >= 10000))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in 15 minutes.");
        windows.put(address, new Window(previous == null ? now + 900 : previous.end, previous == null ? 1 : previous.count + 1));
    }
}
