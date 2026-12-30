package com.sulabh;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends emails through Brevo. Needs BREVO_API_KEY and MAIL_FROM (an address confirmed there), and the site's own address,
 * which Render provides. Without them no email is sent and people reset their password with their recovery code.
 */
@Component
class Mail {
    private static final JsonMapper JSON = new JsonMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String key = setting("BREVO_API_KEY", ""), from = setting("MAIL_FROM", ""), url = setting("MAIL_URL", "https://api.brevo.com/v3/smtp/email");
    final String site = setting("SITE_URL", setting("RENDER_EXTERNAL_URL", "")).replaceAll("/+$", "");

    private static String setting(String name, String otherwise) {
        String v = System.getProperty(name, System.getenv(name));
        return v == null || v.isBlank() ? otherwise : v.strip();
    }

    boolean on() { return !key.isEmpty() && !from.isEmpty() && !site.isEmpty(); }

    /** Nobody waits for the email, and a failed one never stops what they were doing. */
    void send(String to, String name, String subject, String text) {
        String body = JSON.writeValueAsString(Map.of("sender", Map.of("name", "SULABH", "email", from), "to", List.of(Map.of("email", to, "name", name)),
            "subject", subject, "textContent", "Hello " + name + ",\n\n" + text));
        http.sendAsync(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("api-key", key).header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body)).build(), BodyHandlers.ofString()).whenComplete((r, e) -> {
                if (e != null || r.statusCode() >= 300) LoggerFactory.getLogger(Mail.class).warn("An email could not be sent: {}", e != null ? e.toString() : "status " + r.statusCode());
            });
    }
}
