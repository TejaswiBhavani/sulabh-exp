package com.sulabh;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** What the bell shows. The words are put together in the reader's language on the screen. */
@RestController
@RequestMapping("/api/notifications")
class Notices {
    private static final Map<String, String> EMAILS = Map.ofEntries(
        Map.entry("newComplaint", "There is a new complaint for your department"), Map.entry("started", "Work on your complaint has started"),
        Map.entry("resolved", "Your complaint was marked as resolved. Please check it"), Map.entry("closed", "Your complaint was closed"),
        Map.entry("reset", "Your complaint is waiting again"), Map.entry("message", "There is a new message about a complaint"),
        Map.entry("accepted", "The citizen accepted your work"), Map.entry("reopened", "A complaint was sent back as not solved"),
        Map.entry("escalated", "A complaint was escalated"), Map.entry("suggestion", "Your suggestion has a new status"),
        Map.entry("comment", "There is a new comment on your suggestion"), Map.entry("campaign", "There is news from a campaign"));

    private final JdbcClient db;
    private final Mail mail;

    Notices(JdbcClient db, Mail mail) {
        this.db = db;
        this.mail = mail;
    }

    record Notice(long id, String kind, String subject, String link, boolean seen, OffsetDateTime createdAt) {}

    void add(long user, String kind, String subject, String link) {
        db.sql("insert into notifications (user_id, kind, subject, link, created_at) values (?,?,?,?,?)").params(user, kind, subject, link, OffsetDateTime.now()).update();
        if (mail.on()) db.sql("select u.email, u.first_name from users u join spaces s on s.id = u.space_id where u.id = ? and u.active and u.email_updates and not s.demo").param(user)
            .query((rs, n) -> { mail.send(rs.getString(1), rs.getString(2), EMAILS.get(kind), EMAILS.get(kind) + ":\n" + subject + "\n" + mail.site + link + "\n\nYou can turn these emails off in your settings."); return 0; }).optional();
    }

    @GetMapping
    public Map<String, Object> list(@AuthenticationPrincipal Me me) {
        List<Notice> items = db.sql("select id, kind, subject, link, seen, created_at from notifications where user_id = ? order by id desc limit 100").param(me.id()).query(Notice.class).list();
        return Map.of("items", items, "unseen", db.sql("select count(*) from notifications where user_id = ? and not seen").param(me.id()).query(Long.class).single());
    }

    @PostMapping("/{id}/seen")
    public void seen(@AuthenticationPrincipal Me me, @PathVariable long id) {
        db.sql("update notifications set seen = true where id = ? and user_id = ?").params(id, me.id()).update();
    }

    @DeleteMapping("/{id}")
    public void delete(@AuthenticationPrincipal Me me, @PathVariable long id) {
        db.sql("delete from notifications where id = ? and user_id = ?").params(id, me.id()).update();
    }

    @PostMapping("/seen")
    public void seen(@AuthenticationPrincipal Me me) {
        db.sql("update notifications set seen = true where user_id = ? and not seen").param(me.id()).update();
    }
}
