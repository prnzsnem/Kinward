package com.kinward;

import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

@RestController
@RequestMapping("/api/v1/auth")
class AuthController {
    record Register(@NotBlank @Email @Size(max=255) String email, @NotBlank @Size(min=12,max=72) String password,
                    @NotBlank @Size(max=150) String fullName) {}
    record Login(@NotBlank @Email @Size(max=255) String email, @NotBlank @Size(max=72) String password) {}
    private final JdbcTemplate db;
    private final PasswordEncoder passwords;
    private final AuthRateLimiter limiter;
    private final boolean secure;
    private final String dummyHash;
    AuthController(JdbcTemplate db, PasswordEncoder passwords, AuthRateLimiter limiter,
                   @Value("${app.secure-cookies}") boolean secure) {
        this.db = db; this.passwords = passwords; this.limiter = limiter; this.secure = secure;
        dummyHash = passwords.encode(Tokens.create());
    }
    static String email(String value) { return value.strip().toLowerCase(Locale.ROOT); }
    @GetMapping("/csrf") Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken());
    }
    @PostMapping("/register") @ResponseStatus(HttpStatus.CREATED) @Transactional
    Map<String, Object> register(@Valid @RequestBody Register body, HttpServletRequest request, HttpServletResponse response) {
        limiter.check(request.getRemoteAddr());
        checkPassword(body.password());
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO users(id,email,password_hash,full_name) VALUES (?,?,?,?)", id, email(body.email()), passwords.encode(body.password()), body.fullName().strip());
        session(id, request, response);
        return user(id);
    }
    @PostMapping("/login") @Transactional
    Map<String, Object> login(@Valid @RequestBody Login body, HttpServletRequest request, HttpServletResponse response) {
        limiter.check(request.getRemoteAddr());
        checkPassword(body.password());
        var rows = db.queryForList("SELECT id,password_hash FROM users WHERE email=? AND status='ACTIVE'", email(body.email()));
        String hash = rows.isEmpty() ? dummyHash : (String) rows.getFirst().get("password_hash");
        boolean matches = passwords.matches(body.password(), hash);
        if (!matches || rows.isEmpty()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        UUID id = (UUID) rows.getFirst().get("id");
        session(id, request, response);
        return user(id);
    }
    @GetMapping("/me") Map<String, Object> me(Authentication auth) { return user(UUID.fromString(auth.getName())); }
    @PostMapping("/logout") @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request, HttpServletResponse response) {
        revokeCookie(request);
        response.addHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString());
    }
    private void checkPassword(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at most 72 UTF-8 bytes.");
    }
    private Map<String, Object> user(UUID id) {
        return db.queryForMap("SELECT id,email,full_name AS \"fullName\" FROM users WHERE id=?", id);
    }
    private void session(UUID id, HttpServletRequest request, HttpServletResponse response) {
        revokeCookie(request);
        db.update("DELETE FROM auth_sessions WHERE expires_at<=now()");
        String token = Tokens.create();
        db.update("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES (?,?,now()+interval '30 minutes')", Tokens.hash(token), id);
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(token, Duration.ofMinutes(30)).toString());
    }
    private void revokeCookie(HttpServletRequest request) {
        if (request.getCookies() != null) for (Cookie cookie : request.getCookies())
            if (cookie.getName().equals(SecurityConfiguration.SESSION_COOKIE))
                db.update("DELETE FROM auth_sessions WHERE token_hash=?", Tokens.hash(cookie.getValue()));
    }
    private ResponseCookie cookie(String value, Duration age) {
        return ResponseCookie.from(SecurityConfiguration.SESSION_COOKIE, value).httpOnly(true)
            .secure(secure).sameSite("Strict").path("/").maxAge(age).build();
    }
}
