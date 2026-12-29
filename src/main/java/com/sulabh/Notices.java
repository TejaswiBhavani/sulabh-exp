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
    private final JdbcClient db;

    Notices(JdbcClient db) { this.db = db; }

    record Notice(long id, String kind, String subject, String link, boolean seen, OffsetDateTime createdAt) {}

    void add(long user, String kind, String subject, String link) {
        db.sql("insert into notifications (user_id, kind, subject, link, created_at) values (?,?,?,?,?)").params(user, kind, subject, link, OffsetDateTime.now()).update();
    }

    @GetMapping
    public Map<String, Object> list(@AuthenticationPrincipal Me me) {
        List<Notice> items = db.sql("select id, kind, subject, link, seen, created_at from notifications where user_id = ? order by id desc limit 30").param(me.id()).query(Notice.class).list();
        return Map.of("items", items, "unseen", db.sql("select count(*) from notifications where user_id = ? and not seen").param(me.id()).query(Long.class).single());
    }

    @PostMapping("/seen")
    public void seen(@AuthenticationPrincipal Me me) {
        db.sql("update notifications set seen = true where user_id = ? and not seen").param(me.id()).update();
    }
}
