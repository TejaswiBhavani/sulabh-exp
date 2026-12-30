package com.sulabh;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Administrators decide who is an officer or an NGO, and can switch an account off. */
@RestController
@RequestMapping("/api/admin")
class Admin {
    private final JdbcClient db;

    Admin(JdbcClient db) { this.db = db; }

    record User(long id, String name, String username, String email, String role, String department, boolean active, OffsetDateTime createdAt) {}
    record Change(@NotNull String role, String department, boolean active) {}

    @GetMapping("/users")
    public Map<String, Object> users(@AuthenticationPrincipal Me me, @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "0") int page) {
        var args = new ArrayList<Object>(List.of(me.spaceId()));
        String where = " from users where space_id = ?";
        if (!search.isBlank()) {
            where += " and (lower(name) like ? escape '!' or email like ? escape '!' or username like ? escape '!')";
            String like = "%" + search.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            args.addAll(List.of(like, like, like));
        }
        long total = db.sql("select count(*)" + where).params(args).query(Long.class).single();
        args.add(20 * Math.max(0, Math.min(page, 100_000)));
        return Map.of("total", total, "pageSize", 20,
            "items", db.sql("select id, name, username, email, role, department, active, created_at" + where + " order by id desc limit 20 offset ?").params(args).query(User.class).list());
    }

    record Joined(String month, long people) {}

    /** How many people there are, in which roles, and how many joined each month. */
    @GetMapping("/activity")
    public Map<String, Object> activity(@AuthenticationPrincipal Me me) {
        var roles = new java.util.TreeMap<String, Long>();
        db.sql("select role, count(*) from users where space_id = ? and active group by role").param(me.spaceId()).query(rs -> { roles.put(rs.getString(1), rs.getLong(2)); });
        var months = new java.util.TreeMap<String, Long>();
        var now = java.time.YearMonth.now(Stats.INDIA);
        for (int i = 0; i < 12; i++) months.put(now.minusMonths(i).toString(), 0L);
        for (var at : db.sql("select created_at from users where space_id = ? and created_at > ?").params(me.spaceId(), OffsetDateTime.now().minusYears(1)).query(OffsetDateTime.class).list())
            months.computeIfPresent(java.time.YearMonth.from(at.atZoneSameInstant(Stats.INDIA)).toString(), (k, n) -> n + 1);
        return Map.of("roles", roles, "months", months.entrySet().stream().map(e -> new Joined(e.getKey(), e.getValue())).toList(),
            "active", count(me, "select count(distinct t.user_id) from sessions t join users u on u.id = t.user_id where u.space_id = ?"),
            "reporters", count(me, "select count(distinct user_id) from complaints where space_id = ?"));
    }

    private long count(Me me, String sql) { return db.sql(sql).param(me.spaceId()).query(Long.class).single(); }

    @PutMapping("/users/{id}")
    @Transactional
    public void change(@AuthenticationPrincipal Me me, @PathVariable long id, @Valid @RequestBody Change in) {
        if (id == me.id()) throw new Problem(409, "notYourself"); // so there is always an administrator left
        if (!Me.ROLES.contains(in.role)) throw new Problem(400, "invalid");
        String department = in.role.equals("officer") ? Me.category(in.department) : null;
        int n = db.sql("update users set role = ?, department = ?, active = ? where id = ? and space_id = ?").params(Arrays.asList(in.role, department, in.active, id, me.spaceId())).update();
        if (n == 0) throw Problem.notFound();
        if (!in.active) db.sql("delete from sessions where user_id = ?").param(id).update();
    }
}
