package com.sulabh;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Uses the running app over HTTP. Set TEST_DATABASE_URL to run the same tests on PostgreSQL. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AppTest {
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    private static final JsonMapper JSON = new JsonMapper();
    private static final byte[] JPEG = {(byte) 0xff, (byte) 0xd8, (byte) 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3};

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry r) {
        String url = System.getenv("TEST_DATABASE_URL");
        if (url == null) {
            r.add("spring.datasource.url", () -> "jdbc:h2:mem:test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1");
            return;
        }
        App.useDatabaseUrl(url);
    }

    @Value("${local.server.port}") int port;
    @Autowired JdbcClient db;
    @Autowired Complaints complaints;
    @Autowired Limits limits;
    @Autowired Accounts accounts;

    @BeforeEach
    void forgetLimits() throws Exception {
        var counts = Limits.class.getDeclaredField("counts");
        counts.setAccessible(true);
        ((java.util.Map<?, ?>) counts.get(limits)).clear();
    }

    /** One browser: keeps its own cookie. */
    class Browser {
        String cookie = "", email, recovery;

        HttpResponse<String> send(String method, String path, String body, String... headers) throws Exception {
            var q = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Cookie", cookie)
                .method(method, body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(body));
            if (body != null) q.header("Content-Type", "application/json");
            if (headers.length > 0) q.headers(headers);
            var r = HTTP.send(q.build(), BodyHandlers.ofString());
            r.headers().firstValue("Set-Cookie").ifPresent(c -> cookie = c.split(";")[0]);
            return r;
        }

        JsonNode get(String path) throws Exception { return ok("GET", path, null); }

        JsonNode ok(String method, String path, String body) throws Exception {
            var r = send(method, path, body);
            assertThat(r.statusCode()).as(method + " " + path + " " + r.body()).isEqualTo(200);
            return r.body().isEmpty() ? null : JSON.readTree(r.body());
        }

        void fails(int status, String error, String method, String path, String body) throws Exception {
            var r = send(method, path, body);
            assertThat(r.statusCode()).as(path + " " + r.body()).isEqualTo(status);
            assertThat(JSON.readTree(r.body()).get("error").asString()).isEqualTo(error);
        }

        void act(String code, String json) throws Exception { ok("POST", "/api/complaints/" + code + "/act", json); }

        String complain(String category) throws Exception {
            return ok("POST", "/api/complaints", complaint(category)).get("code").asString();
        }

        int upload(String code, byte[] file) throws Exception {
            String b = "xyz";
            var body = new java.io.ByteArrayOutputStream();
            body.write(("--" + b + "\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"a.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n").getBytes());
            body.write(file);
            body.write(("\r\n--" + b + "--\r\n").getBytes());
            return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/complaints/" + code + "/photos")).header("Cookie", cookie)
                .header("Content-Type", "multipart/form-data; boundary=" + b).POST(BodyPublishers.ofByteArray(body.toByteArray())).build(), BodyHandlers.ofString()).statusCode();
        }
    }

    static String complaint(String category) {
        return """
            {"category":"%s","subject":"Street light is broken","description":"The street light at the corner has been off for two weeks.","location":"Station Road","priority":"high"}""".formatted(category);
    }

    Browser person(String role, String department) throws Exception {
        var b = new Browser();
        b.email = UUID.randomUUID() + "@example.com";
        b.recovery = b.ok("POST", "/api/auth/signup", "{\"name\":\"Test Person\",\"email\":\"" + b.email + "\",\"password\":\"long enough\"}").get("recoveryCode").asString();
        db.sql("update users set role = ?, department = ? where email = ?").params(java.util.Arrays.asList(role, department, b.email)).update();
        return b;
    }

    Browser citizen() throws Exception { return person("citizen", null); }

    static String login(String email, String password) { return "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"; }

    @Test
    void signsUpOutAndIn() throws Exception {
        var a = citizen();
        assertThat(a.get("/api/me").get("user").get("email").asString()).isEqualTo(a.email);
        a.ok("POST", "/api/auth/signout", null);
        a.fails(401, "signIn", "GET", "/api/complaints", null);
        a.fails(401, "wrongLogin", "POST", "/api/auth/signin", login(a.email, "not this one"));
        a.fails(401, "wrongLogin", "POST", "/api/auth/signin", login("nobody@example.com", "long enough"));
        a.ok("POST", "/api/auth/signin", login(a.email.toUpperCase(), "long enough"));
        a.get("/api/complaints");
        new Browser().fails(409, "emailTaken", "POST", "/api/auth/signup", "{\"name\":\"X\",\"email\":\"" + a.email + "\",\"password\":\"long enough\"}");
        new Browser().fails(400, "passwordShort", "POST", "/api/auth/signup", "{\"name\":\"X\",\"email\":\"x@example.com\",\"password\":\"short\"}");
    }

    @Test
    void sessionCookieIsProtected() throws Exception {
        var a = citizen();
        var r = a.send("POST", "/api/auth/signin", login(a.email, "long enough"), "X-Forwarded-Proto", "https");
        assertThat(r.headers().firstValue("Set-Cookie").orElseThrow()).contains("HttpOnly", "SameSite=Lax", "Secure");
        assertThat(db.sql("select count(*) from sessions where token_hash = ?").param(a.cookie.split("=")[1]).query(Long.class).single()).isZero();
    }

    @Test
    void guessingPasswordsIsStopped() throws Exception {
        var a = citizen();
        for (int i = 0; i < 8; i++) a.fails(401, "wrongLogin", "POST", "/api/auth/signin", login(a.email, "guess number " + i));
        a.fails(429, "tooMany", "POST", "/api/auth/signin", login(a.email, "long enough"));
    }

    @Test
    void recoveryCodeWorksOnce() throws Exception {
        var a = citizen();
        var b = new Browser();
        String body = "{\"email\":\"" + a.email + "\",\"code\":\"" + a.recovery.toLowerCase() + "\",\"password\":\"a new password\"}";
        assertThat(b.ok("POST", "/api/auth/recover", body).get("recoveryCode").asString()).isNotEqualTo(a.recovery);
        a.fails(401, "signIn", "GET", "/api/complaints", null); // the old device is signed out
        new Browser().fails(401, "wrongCode", "POST", "/api/auth/recover", body);
        new Browser().ok("POST", "/api/auth/signin", login(a.email, "a new password"));
    }

    @Test
    void changesFromOtherSitesAreRefused() throws Exception {
        var a = citizen();
        assertThat(a.send("POST", "/api/complaints", complaint("utilities"), "Sec-Fetch-Site", "cross-site").statusCode()).isEqualTo(403);
        assertThat(a.send("POST", "/api/complaints", complaint("utilities"), "Origin", "https://evil.example").statusCode()).isEqualTo(403);
        assertThat(a.get("/api/complaints").get("total").asInt()).isZero();
    }

    @Test
    void complaintGoesAllTheWay() throws Exception {
        var a = citizen();
        var officer = person("officer", "utilities");
        String code = a.complain("utilities"), path = "/api/complaints/" + code;
        assertThat(officer.get("/api/notifications").get("items").get(0).get("kind").asString()).isEqualTo("newComplaint");
        officer.act(code, "{\"action\":\"start\"}");
        officer.fails(400, "sayWhat", "POST", path + "/act", "{\"action\":\"resolve\"}");
        officer.act(code, "{\"action\":\"resolve\",\"message\":\"New lamp fitted\"}");
        a.fails(400, "sayWhat", "POST", path + "/act", "{\"action\":\"reopen\"}");
        a.act(code, "{\"action\":\"reopen\",\"message\":\"Off again\"}");
        assertThat(a.get(path).get("complaint").has("resolvedAt")).isFalse();
        officer.act(code, "{\"action\":\"resolve\",\"message\":\"Cable replaced\"}");
        officer.fails(403, "forbidden", "POST", path + "/act", "{\"action\":\"accept\",\"rating\":5}");
        a.fails(400, "invalid", "POST", path + "/act", "{\"action\":\"accept\",\"rating\":9}");
        a.act(code, "{\"action\":\"accept\",\"rating\":5,\"message\":\"Thank you\"}");
        a.fails(409, "changed", "POST", path + "/act", "{\"action\":\"reopen\",\"message\":\"again\"}");
        var full = a.get(path);
        assertThat(full.get("complaint").get("status").asString()).isEqualTo("closed");
        assertThat(full.get("events").valueStream().map(e -> e.get("kind").asString()).toList())
            .containsExactly("created", "started", "resolved", "reopened", "resolved", "accepted");
        assertThat(a.get("/api/notifications").get("unseen").asInt()).isEqualTo(3);
        a.ok("POST", "/api/notifications/seen", null);
        assertThat(a.get("/api/notifications").get("unseen").asInt()).isZero();
    }

    @Test
    void complaintsStayPrivate() throws Exception {
        var a = citizen();
        String code = a.complain("transportation"), path = "/api/complaints/" + code;
        for (var other : List.of(citizen(), person("officer", "sanitation"), person("ngo", null))) {
            other.fails(404, "notFound", "GET", path, null);
            other.fails(404, "notFound", "POST", path + "/act", "{\"action\":\"message\",\"message\":\"hi\"}");
            assertThat(other.get("/api/complaints").get("items").valueStream().noneMatch(c -> c.get("code").asString().equals(code))).isTrue();
        }
        a.fails(403, "forbidden", "POST", path + "/act", "{\"action\":\"start\"}");
        a.fails(403, "forbidden", "GET", "/api/admin/users", null);
        a.fails(403, "forbidden", "GET", "/api/complaints.csv", null);
        assertThat(person("admin", null).get(path).get("handles").asBoolean()).isTrue();
    }

    @Test
    void trackingShowsProgressButNoPrivateDetails() throws Exception {
        var a = citizen();
        String code = a.complain("sanitation");
        a.act(code, "{\"action\":\"message\",\"message\":\"my secret phone number\"}");
        String body = new Browser().send("GET", "/api/track/" + code.substring(0, 3).toLowerCase() + "-" + code.substring(3), null).body();
        assertThat(body).contains("pending", "created").doesNotContain("Street light", "Station Road", "Test Person", "secret");
        new Browser().fails(404, "notFound", "GET", "/api/track/SUL00000000", null);
    }

    @Test
    void photosAreCheckedAndPrivate() throws Exception {
        var a = citizen();
        String code = a.complain("sanitation");
        assertThat(a.upload(code, JPEG)).isEqualTo(200);
        assertThat(a.upload(code, "<script>alert(1)</script>".getBytes())).isEqualTo(400);
        a.upload(code, JPEG);
        a.upload(code, JPEG);
        assertThat(a.upload(code, JPEG)).isEqualTo(400);
        long id = a.get("/api/complaints/" + code).get("photos").get(0).get("id").asLong();
        var r = a.send("GET", "/api/complaints/" + code + "/photos/" + id, null);
        assertThat(r.statusCode()).isEqualTo(200);
        assertThat(r.headers().firstValue("Content-Type").orElseThrow()).isEqualTo("image/jpeg");
        assertThat(r.headers().firstValue("X-Content-Type-Options").orElseThrow()).isEqualTo("nosniff");
        citizen().fails(404, "notFound", "GET", "/api/complaints/" + code + "/photos/" + id, null);
        assertThat(citizen().upload(code, JPEG)).isEqualTo(404);
    }

    @Test
    void lateComplaintsAreEscalatedOnce() throws Exception {
        var a = citizen();
        var admin = person("admin", null);
        var officer = person("officer", "other");
        String code = a.complain("other");
        db.sql("update complaints set due_at = ? where code = ?").params(OffsetDateTime.now().minusHours(1), code).update();
        complaints.escalate();
        complaints.escalate();
        var full = a.get("/api/complaints/" + code);
        assertThat(full.get("complaint").get("status").asString()).isEqualTo("escalated");
        assertThat(full.get("events").size()).isEqualTo(2);
        assertThat(admin.get("/api/notifications").get("items").get(0).get("kind").asString()).isEqualTo("escalated");
        officer.fails(403, "forbidden", "POST", "/api/complaints/" + code + "/act", "{\"action\":\"start\"}");
        admin.act(code, "{\"action\":\"start\"}");
        complaints.escalate();
        assertThat(a.get("/api/complaints/" + code).get("complaint").get("status").asString()).isEqualTo("inProgress");
    }

    @Test
    void transferMovesItToTheOtherDepartment() throws Exception {
        var a = citizen();
        var from = person("officer", "sanitation");
        var to = person("officer", "infrastructure");
        String code = a.complain("sanitation");
        from.act(code, "{\"action\":\"transfer\",\"department\":\"infrastructure\"}");
        from.fails(404, "notFound", "GET", "/api/complaints/" + code, null);
        to.act(code, "{\"action\":\"start\"}");
    }

    @Test
    void searchTreatsSpecialCharactersAsText() throws Exception {
        var a = citizen();
        a.complain("sanitation");
        assertThat(a.get("/api/complaints?search=STREET").get("total").asInt()).isEqualTo(1);
        assertThat(a.get("/api/complaints?search=%25").get("total").asInt()).isZero();
        assertThat(a.get("/api/complaints?search=_").get("total").asInt()).isZero();
        assertThat(a.get("/api/complaints?status=open").get("total").asInt()).isEqualTo(1);
        assertThat(a.get("/api/complaints?status=resolved").get("total").asInt()).isZero();
    }

    @Test
    void csvCannotRunFormulas() throws Exception {
        var a = citizen();
        a.ok("POST", "/api/complaints", complaint("other").replace("Street light is broken", "=HYPERLINK(1)"));
        assertThat(person("officer", "other").send("GET", "/api/complaints.csv", null).body()).contains("\"'=HYPERLINK(1)\"");
    }

    @Test
    void suggestionsCanBeSupportedAndDiscussed() throws Exception {
        var a = citizen();
        var b = citizen();
        long id = a.ok("POST", "/api/suggestions", "{\"title\":\"More benches\",\"description\":\"There are too few benches near the bus stop.\",\"category\":\"infrastructure\"}").get("id").asLong();
        String path = "/api/suggestions/" + id;
        b.ok("PUT", path + "/support", null);
        b.ok("PUT", path + "/support", null);
        b.ok("POST", path + "/comments", "{\"body\":\"Yes please\"}");
        var seen = new Browser().get(path); // no account needed to read
        assertThat(seen.get("suggestion").get("supports").asInt()).isEqualTo(1);
        assertThat(seen.get("comments").get(0).get("body").asString()).isEqualTo("Yes please");
        new Browser().fails(401, "signIn", "PUT", path + "/support", null);
        b.fails(403, "forbidden", "DELETE", path, null);
        b.fails(403, "forbidden", "PUT", path + "/status", "{\"status\":\"implemented\"}");
        person("admin", null).ok("PUT", path + "/status", "{\"status\":\"implemented\"}");
        assertThat(a.get("/api/notifications").get("unseen").asInt()).isEqualTo(2);
        a.fails(404, "notFound", "DELETE", path + "/comments/" + seen.get("comments").get(0).get("id").asLong(), null);
        a.ok("DELETE", path, null);
        a.fails(404, "notFound", "GET", path, null);
    }

    @Test
    void campaignsBelongToNgos() throws Exception {
        String body = "{\"title\":\"Plant trees\",\"description\":\"We plant fifty trees along the main road.\",\"goal\":10}";
        var a = citizen();
        a.fails(403, "forbidden", "POST", "/api/campaigns", body);
        var ngo = person("ngo", null);
        String path = "/api/campaigns/" + ngo.ok("POST", "/api/campaigns", body).get("id").asLong();
        a.ok("PUT", path + "/member", null);
        a.fails(403, "forbidden", "POST", path + "/posts", "{\"body\":\"hello\"}");
        ngo.ok("POST", path + "/posts", "{\"body\":\"We start on Sunday\"}");
        assertThat(a.get("/api/notifications").get("items").get(0).get("kind").asString()).isEqualTo("campaign");
        ngo.ok("POST", path + "/close", null);
        citizen().fails(409, "changed", "PUT", path + "/member", null);
        assertThat(new Browser().get(path).get("campaign").get("members").asInt()).isEqualTo(1);
    }

    @Test
    void adminManagesPeople() throws Exception {
        var admin = person("admin", null);
        var a = citizen();
        long id = admin.get("/api/admin/users?search=" + a.email).get("items").get(0).get("id").asLong();
        admin.ok("PUT", "/api/admin/users/" + id, "{\"role\":\"officer\",\"department\":\"utilities\",\"active\":true}");
        assertThat(a.get("/api/me").get("user").get("department").asString()).isEqualTo("utilities");
        admin.fails(400, "invalid", "PUT", "/api/admin/users/" + id, "{\"role\":\"officer\",\"active\":true}");
        admin.ok("PUT", "/api/admin/users/" + id, "{\"role\":\"citizen\",\"active\":false}");
        a.fails(401, "signIn", "GET", "/api/complaints", null);
        a.fails(403, "disabled", "POST", "/api/auth/signin", login(a.email, "long enough"));
        long own = admin.get("/api/me").get("user").get("id").asLong();
        admin.fails(409, "notYourself", "PUT", "/api/admin/users/" + own, "{\"role\":\"citizen\",\"active\":true}");
    }

    @Test
    void settingsAndDeletingAnAccount() throws Exception {
        var a = citizen();
        String code = a.complain("sanitation");
        a.ok("PUT", "/api/me", "{\"name\":\"New Name\",\"phone\":\"+91 98765 43210\"}");
        a.fails(400, "invalid", "PUT", "/api/me", "{\"name\":\"New Name\",\"phone\":\"call me\"}");
        a.fails(403, "wrongPassword", "POST", "/api/me/password", "{\"current\":\"wrong one\",\"password\":\"another password\"}");
        a.ok("POST", "/api/me/password", "{\"current\":\"long enough\",\"password\":\"another password\"}");
        assertThat(a.get("/api/me").get("user").get("name").asString()).isEqualTo("New Name");
        a.fails(403, "wrongPassword", "POST", "/api/me/delete", "{\"password\":\"long enough\"}");
        a.ok("POST", "/api/me/delete", "{\"password\":\"another password\"}");
        assertThat(db.sql("select count(*) from complaints where code = ?").param(code).query(Long.class).single()).isZero();
        a.fails(401, "wrongLogin", "POST", "/api/auth/signin", login(a.email, "another password"));
    }

    @Test
    void demoIsSeparateAndLetsYouTakeEveryRole() throws Exception {
        var d = new Browser();
        d.ok("POST", "/api/demo", "{\"role\":\"citizen\"}");
        String code = d.complain("sanitation");
        d.ok("POST", "/api/demo", "{\"role\":\"officer\"}");
        d.act(code, "{\"action\":\"start\"}");
        d.ok("POST", "/api/demo", "{\"role\":\"admin\"}");
        assertThat(d.get("/api/admin/users").get("total").asInt()).isEqualTo(6);
        assertThat(d.get("/api/complaints").get("total").asInt()).isEqualTo(14);
        assertThat(d.get("/api/stats").get("received").asInt()).isEqualTo(14);
        d.ok("POST", "/api/demo", "{\"role\":\"ngo\"}");
        assertThat(d.get("/api/campaigns").size()).isEqualTo(1);
        d.fails(403, "notInDemo", "POST", "/api/me/delete", "{\"password\":\"x\"}");

        person("admin", null).fails(404, "notFound", "GET", "/api/complaints/" + code, null);
        citizen().fails(403, "forbidden", "POST", "/api/demo", "{\"role\":\"admin\"}");
        assertThat(new Browser().get("/api/suggestions?search=solar").size()).isZero();

        db.sql("update spaces set expires_at = ? where demo").param(OffsetDateTime.now().minusMinutes(1)).update();
        d.fails(401, "signIn", "GET", "/api/complaints", null);
        accounts.tidy();
        assertThat(db.sql("select count(*) from complaints where code = ?").param(code).query(Long.class).single()).isZero();
    }

    @Test
    void publicNumbersAreCounted() throws Exception {
        int before = new Browser().get("/api/stats?department=publicServices").get("received").asInt();
        var a = citizen();
        String code = a.complain("publicServices");
        a.complain("publicServices");
        person("officer", "publicServices").act(code, "{\"action\":\"resolve\",\"message\":\"Done\"}");
        var s = new Browser().get("/api/stats?department=publicServices");
        assertThat(s.get("received").asInt()).isEqualTo(before + 2);
        assertThat(s.get("resolved").asInt()).isEqualTo(1);
        assertThat(s.get("months").size()).isEqualTo(6);
        assertThat(s.get("days").asDouble()).isLessThan(1);
    }

    @Test
    void badRequestsGetAClearAnswer() throws Exception {
        var a = citizen();
        a.fails(400, "invalid", "POST", "/api/complaints", "{not json");
        a.fails(400, "invalid", "POST", "/api/complaints", complaint("nonsense"));
        a.fails(400, "invalid", "GET", "/api/suggestions/abc", null);
        a.fails(404, "notFound", "GET", "/api/nothing", null);
    }

    @Test
    void readsDatabaseAddresses() {
        String[] before = {System.getProperty("spring.datasource.url"), System.getProperty("spring.datasource.username"), System.getProperty("spring.datasource.password")};
        try {
            App.useDatabaseUrl("psql 'postgresql://me:p%40ss+1@db.example.com/shop?sslmode=require&channel_binding=require'");
            assertThat(System.getProperty("spring.datasource.url")).isEqualTo("jdbc:postgresql://db.example.com:5432/shop?prepareThreshold=0&sslmode=require");
            assertThat(System.getProperty("spring.datasource.password")).isEqualTo("p@ss+1");
        } finally {
            for (int i = 0; i < 3; i++) {
                String key = List.of("spring.datasource.url", "spring.datasource.username", "spring.datasource.password").get(i);
                if (before[i] == null) System.clearProperty(key); else System.setProperty(key, before[i]);
            }
        }
    }
}
