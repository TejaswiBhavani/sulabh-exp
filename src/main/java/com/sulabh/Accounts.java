package com.sulabh;

import jakarta.annotation.PostConstruct;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Creating an account, signing in and out, recovery codes and settings. */
@RestController
@RequestMapping("/api")
class Accounts {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // none that look alike

    private final JdbcClient db;
    private final PasswordEncoder encoder;
    private final Limits limits;
    private final String nobody;

    Accounts(JdbcClient db, PasswordEncoder encoder, Limits limits) {
        this.db = db;
        this.encoder = encoder;
        this.limits = limits;
        this.nobody = encoder.encode("nobody");
    }

    record SignUp(@NotBlank @Size(max = 80) String name, @NotBlank @Email @Size(max = 254) String email, @NotBlank String password,
                  @Pattern(regexp = "^$|^[+0-9 ()-]{7,20}$") String phone) {}
    record SignIn(@NotBlank String email, @NotBlank String password) {}
    record Recover(@NotBlank String email, @NotBlank String code, @NotBlank String password) {}
    record Profile(@NotBlank @Size(max = 80) String name, @Pattern(regexp = "^$|^[+0-9 ()-]{7,20}$") String phone) {}
    record NewPassword(@NotBlank String current, @NotBlank String password) {}
    record Confirm(@NotBlank String password) {}
    private record Login(long id, String passwordHash, String recoveryHash, boolean active) {}

    /** The first administrator comes from the server's settings, never from the sign-up form. */
    @PostConstruct
    void firstAdmin() {
        String email = System.getenv("ADMIN_EMAIL"), password = System.getenv("ADMIN_PASSWORD");
        if (email == null || email.isBlank() || password == null || password.isBlank()) return;
        if (db.sql("select count(*) from users where space_id = 1 and role = 'admin'").query(Long.class).single() > 0) return;
        if (find(email) != null) {
            LoggerFactory.getLogger(Accounts.class).warn("ADMIN_EMAIL already belongs to an ordinary account, so no administrator was created");
            return;
        }
        add(1, email, "Administrator", null, "admin", null, encoder.encode(checked(password)), null);
    }

    long add(long space, String email, String name, String phone, String role, String department, String hash, String recovery) {
        return Db.insert(db.sql("insert into users (space_id, email, name, phone, role, department, password_hash, recovery_hash, created_at) values (?,?,?,?,?,?,?,?,?)")
            .params(Arrays.asList(space, clean(email), name.strip(), blankToNull(phone), role, department, hash, recovery, OffsetDateTime.now())));
    }

    @PostMapping("/auth/signup")
    @Transactional
    public Map<String, String> signUp(@Valid @RequestBody SignUp in, HttpServletRequest q, HttpServletResponse r) {
        limits.hit("signup " + q.getRemoteAddr(), 20, 60);
        String hash = encoder.encode(checked(in.password)), code = code(16);
        long id;
        try {
            id = add(1, in.email, in.name, in.phone, "citizen", null, hash, sha(code));
        } catch (DuplicateKeyException e) {
            throw new Problem(409, "emailTaken");
        }
        start(id, q, r);
        return Map.of("recoveryCode", dashed(code));
    }

    @PostMapping("/auth/signin")
    public void signIn(@Valid @RequestBody SignIn in, HttpServletRequest q, HttpServletResponse r) {
        String ip = q.getRemoteAddr(), key = "signin " + ip + " " + clean(in.email);
        limits.hit("signin " + ip, 60, 15);
        limits.hit(key, 8, 15);
        Login u = find(in.email);
        // Takes as long for an unknown address, so nobody can find out who has an account
        boolean ok = encoder.matches(cut(in.password), u == null || u.passwordHash == null ? nobody : u.passwordHash);
        if (u == null || !ok) throw new Problem(401, "wrongLogin");
        if (!u.active) throw new Problem(403, "disabled");
        limits.clear(key);
        start(u.id, q, r);
    }

    @PostMapping("/auth/signout")
    public void signOut(HttpServletRequest q, HttpServletResponse r) {
        String token = Security.token(q);
        if (token != null) db.sql("delete from sessions where token_hash = ?").param(sha(token)).update();
        Security.setCookie(q, r, "", 0);
    }

    /** There is no email service, so people get back in with the code they were given at sign-up. */
    @PostMapping("/auth/recover")
    @Transactional
    public Map<String, String> recover(@Valid @RequestBody Recover in, HttpServletRequest q, HttpServletResponse r) {
        limits.hit("recover " + q.getRemoteAddr(), 10, 15);
        Login u = find(in.email);
        String given = sha(in.code.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""));
        if (u == null || u.recoveryHash == null || !MessageDigest.isEqual(u.recoveryHash.getBytes(), given.getBytes())) throw new Problem(401, "wrongCode");
        if (!u.active) throw new Problem(403, "disabled");
        String code = code(16);
        db.sql("update users set password_hash = ?, recovery_hash = ? where id = ?").params(encoder.encode(checked(in.password)), sha(code), u.id).update();
        db.sql("delete from sessions where user_id = ?").param(u.id).update();
        start(u.id, q, r);
        return Map.of("recoveryCode", dashed(code));
    }

    @GetMapping("/me")
    public Map<String, Object> me(@AuthenticationPrincipal Object who) {
        return who instanceof Me me ? Map.of("user", me) : Map.of();
    }

    @PutMapping("/me")
    public void update(@AuthenticationPrincipal Me me, @Valid @RequestBody Profile in) {
        db.sql("update users set name = ?, phone = ? where id = ?").params(Arrays.asList(in.name.strip(), blankToNull(in.phone), me.id())).update();
    }

    @PostMapping("/me/password")
    @Transactional
    public void password(@AuthenticationPrincipal Me me, @Valid @RequestBody NewPassword in, HttpServletRequest q, HttpServletResponse r) {
        confirm(me, in.current);
        db.sql("update users set password_hash = ? where id = ?").params(encoder.encode(checked(in.password)), me.id()).update();
        db.sql("delete from sessions where user_id = ?").param(me.id()).update(); // signs out every other device
        start(me.id(), q, r);
    }

    @PostMapping("/me/recovery")
    public Map<String, String> newCode(@AuthenticationPrincipal Me me, @Valid @RequestBody Confirm in) {
        confirm(me, in.password);
        String code = code(16);
        db.sql("update users set recovery_hash = ? where id = ?").params(sha(code), me.id()).update();
        return Map.of("recoveryCode", dashed(code));
    }

    @PostMapping("/me/delete")
    @Transactional
    public void delete(@AuthenticationPrincipal Me me, @Valid @RequestBody Confirm in, HttpServletRequest q, HttpServletResponse r) {
        confirm(me, in.password);
        if (me.admin() && db.sql("select count(*) from users where space_id = ? and role = 'admin' and active").param(me.spaceId()).query(Long.class).single() < 2)
            throw new Problem(409, "lastAdmin");
        db.sql("delete from users where id = ?").param(me.id()).update();
        Security.setCookie(q, r, "", 0);
    }

    private void confirm(Me me, String password) {
        if (me.demo()) throw new Problem(403, "notInDemo");
        limits.hit("confirm " + me.id(), 8, 15);
        String hash = db.sql("select password_hash from users where id = ?").param(me.id()).query(String.class).single();
        if (!encoder.matches(cut(password), hash)) throw new Problem(403, "wrongPassword");
        limits.clear("confirm " + me.id());
    }

    void start(long user, HttpServletRequest q, HttpServletResponse r) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        db.sql("insert into sessions (token_hash, user_id, expires_at) values (?,?,?)").params(sha(token), user, OffsetDateTime.now().plusDays(30)).update();
        Security.setCookie(q, r, token, 30);
    }

    Me bySession(String token) {
        if (token == null || token.length() != 64) return null;
        return db.sql("""
            select u.id, u.space_id, s.demo, u.email, u.name, u.phone, u.role, u.department
            from sessions t join users u on u.id = t.user_id join spaces s on s.id = u.space_id
            where t.token_hash = ? and t.expires_at > ? and u.active and (s.expires_at is null or s.expires_at > ?)""")
            .params(sha(token), OffsetDateTime.now(), OffsetDateTime.now())
            .query((rs, n) -> new Me(rs.getLong(1), rs.getLong(2), rs.getBoolean(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8)))
            .optional().orElse(null);
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 3_600_000)
    void tidy() {
        db.sql("delete from sessions where expires_at < ?").param(OffsetDateTime.now()).update();
        db.sql("delete from spaces where demo and expires_at < ?").param(OffsetDateTime.now()).update();
    }

    private Login find(String email) {
        return db.sql("select id, password_hash, recovery_hash, active from users where space_id = 1 and email = ?").param(clean(email))
            .query((rs, n) -> new Login(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getBoolean(4))).optional().orElse(null);
    }

    private static String checked(String password) {
        if (password.length() < 8) throw new Problem(400, "passwordShort");
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw new Problem(400, "passwordLong"); // BCrypt reads no further
        return password;
    }

    private static String cut(String s) { return s.length() > 72 ? s.substring(0, 72) : s; }
    private static String clean(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.strip(); }

    static String code(int length) {
        var b = new StringBuilder();
        for (int i = 0; i < length; i++) b.append(LETTERS.charAt(RANDOM.nextInt(LETTERS.length())));
        return b.toString();
    }

    private static String dashed(String code) { return code.replaceAll("(.{4})(?=.)", "$1-"); }

    static String sha(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
