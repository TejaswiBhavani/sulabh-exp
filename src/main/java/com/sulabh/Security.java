package com.sulabh;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class Security {
    static final String COOKIE = "sulabh_session";

    @Bean
    PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(); }

    /** Signing in is done in Accounts, so Spring must not create a user of its own. */
    @Bean
    UserDetailsService noDefaultUser() { return name -> { throw new org.springframework.security.core.userdetails.UsernameNotFoundException(name); }; }

    @Bean
    SecurityFilterChain chain(HttpSecurity http, Accounts accounts) throws Exception {
        return http
            .csrf(c -> c.disable()) // SessionFilter refuses changes that come from other sites
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(c -> c.disable()).formLogin(f -> f.disable()).httpBasic(b -> b.disable()).logout(l -> l.disable())
            .authorizeHttpRequests(a -> a
                .requestMatchers("/api/health", "/api/auth/**", "/api/demo", "/api/track/**", "/api/stats").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/me", "/api/suggestions/**", "/api/campaigns/**").permitAll()
                .requestMatchers("/api/admin/**").hasAuthority("admin")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll())
            .exceptionHandling(e -> e
                .authenticationEntryPoint((q, r, x) -> refuse(r, 401, "signIn"))
                .accessDeniedHandler((q, r, x) -> refuse(r, 403, "forbidden")))
            .headers(h -> h
                .contentSecurityPolicy(c -> c.policyDirectives("default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"))
                .permissionsPolicyHeader(p -> p.policy("camera=(), microphone=(self), geolocation=(self)"))
                .cacheControl(c -> c.disable()))
            .addFilterBefore(new SessionFilter(accounts), AuthorizationFilter.class)
            .build();
    }

    static void refuse(HttpServletResponse r, int status, String code) throws IOException {
        r.setStatus(status);
        r.setContentType("application/json");
        r.getWriter().write("{\"error\":\"" + code + "\"}");
    }

    static String token(HttpServletRequest q) {
        if (q.getCookies() != null) for (Cookie c : q.getCookies()) if (c.getName().equals(COOKIE)) return c.getValue();
        return null;
    }

    static void setCookie(HttpServletRequest q, HttpServletResponse r, String token, int days) {
        r.addHeader("Set-Cookie", ResponseCookie.from(COOKIE, token).httpOnly(true).secure(q.isSecure()).sameSite("Lax").path("/")
            .maxAge(java.time.Duration.ofSeconds(days < 0 ? -1 : days * 86_400L)).build().toString());
    }

    /** Works out who is asking from the session cookie. */
    static class SessionFilter extends OncePerRequestFilter {
        private final Accounts accounts;

        SessionFilter(Accounts accounts) { this.accounts = accounts; }

        @Override
        protected boolean shouldNotFilter(HttpServletRequest q) { return !q.getRequestURI().startsWith("/api/"); }

        @Override
        protected void doFilterInternal(HttpServletRequest q, HttpServletResponse r, FilterChain chain) throws ServletException, IOException {
            if (!List.of("GET", "HEAD", "OPTIONS").contains(q.getMethod()) && fromElsewhere(q)) {
                refuse(r, 403, "forbidden");
                return;
            }
            r.setHeader("Cache-Control", "no-store");
            Me me = accounts.bySession(token(q));
            if (me != null) SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(me, null,
                List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority(me.role()))));
            chain.doFilter(q, r);
        }

        private static boolean fromElsewhere(HttpServletRequest q) {
            String site = q.getHeader("Sec-Fetch-Site");
            if (site != null) return !site.equals("same-origin") && !site.equals("none");
            String origin = q.getHeader("Origin");
            if (origin == null) return false;
            try {
                return !q.getServerName().equalsIgnoreCase(URI.create(origin).getHost());
            } catch (IllegalArgumentException e) {
                return true;
            }
        }
    }
}
