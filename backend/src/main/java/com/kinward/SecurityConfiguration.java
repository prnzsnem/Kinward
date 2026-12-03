package com.kinward;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.*;
import org.springframework.security.web.csrf.*;
import org.springframework.security.web.session.SessionManagementFilter;
import org.springframework.web.cors.*;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import java.util.*;

@Configuration
class SecurityConfiguration {
    static final String SESSION_COOKIE = "kinward_session";
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean SecurityFilterChain security(HttpSecurity http, JdbcTemplate db,
                                       @Value("${app.secure-cookies}") boolean secure) throws Exception {
        var csrf = new CookieCsrfTokenRepository();
        csrf.setCookieCustomizer(c -> c.httpOnly(true).secure(secure).sameSite("Strict").path("/"));
        var sessionFilter = new OncePerRequestFilter() {
            @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                                       FilterChain chain) throws ServletException, IOException {
                if (request.getCookies() != null) {
                    for (Cookie cookie : request.getCookies()) {
                        if (!SESSION_COOKIE.equals(cookie.getName())) continue;
                        var users = db.queryForList("""
                            SELECT s.user_id::text FROM auth_sessions s JOIN users u ON u.id=s.user_id
                            WHERE s.token_hash=? AND s.expires_at>now() AND u.status='ACTIVE'
                            """, String.class, Tokens.hash(cookie.getValue()));
                        if (!users.isEmpty()) SecurityContextHolder.getContext().setAuthentication(
                            new UsernamePasswordAuthenticationToken(users.getFirst(), null, List.of()));
                        break;
                    }
                }
                chain.doFilter(request, response);
            }
        };
        return http.cors(Customizer.withDefaults())
            .csrf(c -> c.csrfTokenRepository(csrf).csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(c -> c.disable())
            .authorizeHttpRequests(a -> a.requestMatchers("/api/v1/auth/csrf", "/api/v1/auth/register", "/api/v1/auth/login", "/actuator/health").permitAll().anyRequest().authenticated())
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> jsonError(res, 401, "Please sign in."))
                .accessDeniedHandler((req, res, ex) -> jsonError(res, 403, "Request denied. Refresh and try again.")))
            .headers(h -> h.contentSecurityPolicy(c -> c.policyDirectives("default-src 'none'; frame-ancestors 'none'")))
            // Restoring a Kinward session must not trigger Spring's login-time CSRF reset.
            .addFilterAfter(sessionFilter, SessionManagementFilter.class).build();
    }
    static void jsonError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }
    @Bean CorsConfigurationSource cors(@Value("${app.allowed-origin}") String origin) {
        var c = new CorsConfiguration();
        c.setAllowedOrigins(List.of(origin));
        c.setAllowedMethods(List.of("GET", "POST", "PATCH", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
        c.setAllowCredentials(true);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", c);
        return source;
    }
}
