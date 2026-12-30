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
    private Mail mail;
    private final String nobody;

    Accounts(JdbcClient db, PasswordEncoder encoder, Limits limits, Mail mail) {
        this.db = db;
        this.encoder = encoder;
        this.limits = limits;
        this.mail = mail;
        this.nobody = encoder.encode("nobody");
    }

    record SignUp(@NotBlank @Size(max = 80) String firstName, @NotBlank @Size(max = 80) String lastName, @NotBlank @Pattern(regexp = "^[a-zA-Z0-9_]{3,30}$") String username, @NotBlank @Email @Size(max = 254) String email, @NotBlank String password,
                  @Pattern(regexp = "^$|^[+0-9 ()-]{7,20}$") String phone) {}
    record SignIn(@NotBlank String email, @NotBlank String password, Boolean remember) {}
    record Forgot(@NotBlank String email) {}
    record Reset(@NotBlank String token, @NotBlank String password) {}
    record Recover(@NotBlank String email, @NotBlank String code, @NotBlank String password) {}
    record Profile(@NotBlank @Size(max = 80) String firstName, @Size(max = 80) String lastName, @Pattern(regexp = "^$|^[+0-9 ()-]{7,20}$") String phone, boolean emailUpdates) {}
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
        add(1, email, "admin", "Administrator", "", null, "admin", null, encoder.encode(checked(password)), null);
    }

    long add(long space, String email, String username, String first, String last, String phone, String role, String department, String hash, String recovery) {
        return Db.insert(db.sql("insert into users (space_id, email, username, first_name, name, phone, role, department, password_hash, recovery_hash, created_at) values (?,?,?,?,?,?,?,?,?,?,?)")
            .params(Arrays.asList(space, clean(email), clean(username), first.strip(), (first.strip() + " " + last.strip()).strip(), blankToNull(phone), role, department, hash, recovery, OffsetDateTime.now())));
    }

    @PostMapping("/auth/signup")
    @Transactional
    public Map<String, String> signUp(@Valid @RequestBody SignUp in, HttpServletRequest q, HttpServletResponse r) {
        limits.hit("signup " + q.getRemoteAddr(), 20, 60);
        String hash = encoder.encode(checked(in.password)), code = code(16);
        if (clean(in.username).equals("admin") || db.sql("select count(*) from users where space_id = 1 and username = ?").param(clean(in.username)).query(Long.class).single() > 0)
            throw new Problem(409, "usernameTaken");
        long id;
        try {
            id = add(1, in.email, in.username, in.firstName, in.lastName, in.phone, "citizen", null, hash, sha(code));
        } catch (DuplicateKeyException e) {
            throw new Problem(409, "emailTaken");
        }
        start(id, true, q, r);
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
        start(u.id, Boolean.TRUE.equals(in.remember), q, r);
    }

    @PostMapping("/auth/signout")
    public void signOut(HttpServletRequest q, HttpServletResponse r) {
        String token = Security.token(q);
        if (token != null) db.sql("delete from sessions where token_hash = ?").param(sha(token)).update();
        Security.setCookie(q, r, "", 0);
    }

    /** The answer is the same whether the address has an account or not. */
    @PostMapping("/auth/forgot")
    public void forgot(@Valid @RequestBody Forgot in, HttpServletRequest q) {
        if (!mail.on()) throw new Problem(409, "noMail");
        limits.hit("forgot " + q.getRemoteAddr(), 10, 60);
        limits.hit("forgot " + clean(in.email), 3, 60);
        db.sql("select id, email, first_name from users where space_id = 1 and active and email = ?").param(clean(in.email)).query((rs, n) -> {
            String token = secret();
            db.sql("insert into resets (token_hash, user_id, expires_at) values (?,?,?)").params(sha(token), rs.getLong(1), OffsetDateTime.now().plusHours(1)).update();
            mail.send(rs.getString(2), rs.getString(3), "Reset your SULABH password", "Use this link within one hour to choose a new password:\n" + mail.site + "/reset-password#" + token
                + "\n\nIf you did not ask for this, you can ignore this email.");
            return 0;
        }).optional();
    }

    @PostMapping("/auth/reset")
    @Transactional
    public void reset(@Valid @RequestBody Reset in, HttpServletRequest q) {
        limits.hit("reset " + q.getRemoteAddr(), 20, 60);
        String hash = encoder.encode(checked(in.password));
        long user = db.sql("select user_id from resets where token_hash = ? and expires_at > ?").params(sha(in.token), OffsetDateTime.now()).query(Long.class).optional()
            .orElseThrow(() -> new Problem(401, "wrongLink"));
        db.sql("update users set password_hash = ? where id = ?").params(hash, user).update();
        db.sql("delete from resets where user_id = ?").param(user).update();
        db.sql("delete from sessions where user_id = ?").param(user).update();
    }

    /** The code people are given at sign-up lets them back in without any email. */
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
        start(u.id, false, q, r);
        return Map.of("recoveryCode", dashed(code));
    }

    @GetMapping("/me")
    public Map<String, Object> me(@AuthenticationPrincipal Object who) {
        return who instanceof Me me ? Map.of("mail", mail.on(), "user", me) : Map.of("mail", mail.on());
    }

    @PutMapping("/me")
    public void update(@AuthenticationPrincipal Me me, @Valid @RequestBody Profile in) {
        db.sql("update users set first_name = ?, name = ?, phone = ?, email_updates = ? where id = ?")
            .params(Arrays.asList(in.firstName.strip(), (in.firstName.strip() + " " + (in.lastName == null ? "" : in.lastName.strip())).strip(), blankToNull(in.phone), in.emailUpdates, me.id())).update();
    }

    @PostMapping("/me/password")
    @Transactional
    public void password(@AuthenticationPrincipal Me me, @Valid @RequestBody NewPassword in, HttpServletRequest q, HttpServletResponse r) {
        confirm(me, in.current);
        db.sql("update users set password_hash = ? where id = ?").params(encoder.encode(checked(in.password)), me.id()).update();
        db.sql("delete from sessions where user_id = ?").param(me.id()).update(); // signs out every other device
        start(me.id(), false, q, r);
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

    private static String secret() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    /** "Remember me" keeps somebody signed in for 30 days, otherwise until the browser is closed. */
    void start(long user, boolean remember, HttpServletRequest q, HttpServletResponse r) {
        String token = secret();
        db.sql("insert into sessions (token_hash, user_id, expires_at) values (?,?,?)").params(sha(token), user, OffsetDateTime.now().plusDays(remember ? 30 : 1)).update();
        Security.setCookie(q, r, token, remember ? 30 : -1);
    }

    Me bySession(String token) {
        if (token == null || token.length() != 64) return null;
        return db.sql("""
            select u.id, u.space_id, s.demo, u.email, u.username, u.first_name, u.name, u.phone, u.email_updates, u.role, u.department
            from sessions t join users u on u.id = t.user_id join spaces s on s.id = u.space_id
            where t.token_hash = ? and t.expires_at > ? and u.active and (s.expires_at is null or s.expires_at > ?)""")
            .params(sha(token), OffsetDateTime.now(), OffsetDateTime.now())
            .query((rs, n) -> new Me(rs.getLong(1), rs.getLong(2), rs.getBoolean(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getBoolean(9), rs.getString(10), rs.getString(11)))
            .optional().orElse(null);
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 3_600_000)
    void tidy() {
        db.sql("delete from sessions where expires_at < ?").param(OffsetDateTime.now()).update();
        db.sql("delete from resets where expires_at < ?").param(OffsetDateTime.now()).update();
        db.sql("delete from spaces where demo and expires_at < ?").param(OffsetDateTime.now()).update();
    }

    /** Finds an account by its email address or username. */
    private Login find(String email) {
        return db.sql("select id, password_hash, recovery_hash, active from users where space_id = 1 and (email = ? or username = ?)").params(clean(email), clean(email))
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
