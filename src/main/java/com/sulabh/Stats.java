package com.sulabh;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** The public numbers. Everything is counted from real complaints and nothing names a person. */
@RestController
class Stats {
    static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private final JdbcClient db;

    Stats(JdbcClient db) { this.db = db; }

    record Row(String department, String status, OffsetDateTime createdAt, OffsetDateTime dueAt, OffsetDateTime resolvedAt, Integer rating) {}
    record Month(String month, int received, int resolved) {}
    record Department(String department, int received, int resolved, int late, Double days) {}

    @GetMapping("/api/stats")
    public Map<String, Object> stats(@AuthenticationPrincipal Object who, @RequestParam(defaultValue = "365") int days, @RequestParam(defaultValue = "") String department) {
        OffsetDateTime now = OffsetDateTime.now();
        var args = new ArrayList<Object>(List.of(who instanceof Me me ? me.spaceId() : 1L, now.minusDays(Math.max(1, Math.min(days, 3650)))));
        String where = " where space_id = ? and created_at >= ?";
        if (!department.isEmpty()) { where += " and department = ?"; args.add(department); }
        List<Row> rows = db.sql("select department, status, created_at, due_at, resolved_at, rating from complaints" + where).params(args).query(Row.class).list();

        var months = new TreeMap<YearMonth, int[]>();
        YearMonth last = YearMonth.from(now.atZoneSameInstant(INDIA));
        for (int i = 0; i < 6; i++) months.put(last.minusMonths(i), new int[2]);
        for (Row r : rows) {
            int[] in = months.get(YearMonth.from(r.createdAt.atZoneSameInstant(INDIA)));
            if (in != null) in[0]++;
            int[] out = r.resolvedAt == null ? null : months.get(YearMonth.from(r.resolvedAt.atZoneSameInstant(INDIA)));
            if (out != null) out[1]++;
        }
        var ratings = rows.stream().filter(r -> r.rating != null).mapToInt(r -> r.rating).average();
        var result = new java.util.LinkedHashMap<String, Object>();
        result.put("received", rows.size());
        result.put("resolved", rows.stream().filter(r -> r.resolvedAt != null).count());
        result.put("open", rows.stream().filter(Stats::open).count());
        result.put("late", rows.stream().filter(r -> late(r, now)).count());
        result.put("days", average(rows));
        result.put("rating", ratings.isPresent() ? ratings.getAsDouble() : null);
        long space = who instanceof Me me ? me.spaceId() : 1;
        result.put("users", db.sql("select count(*) from users where space_id = ? and active").param(space).query(Long.class).single());
        result.put("newUsers", db.sql("select count(*) from users where space_id = ? and active and created_at >= ?").params(space, args.get(1)).query(Long.class).single());
        result.put("months", months.entrySet().stream().map(e -> new Month(e.getKey().toString(), e.getValue()[0], e.getValue()[1])).toList());
        result.put("departments", rows.stream().map(Row::department).distinct().sorted().map(d -> {
            var own = rows.stream().filter(r -> r.department.equals(d)).toList();
            return new Department(d, own.size(), (int) own.stream().filter(r -> r.resolvedAt != null).count(), (int) own.stream().filter(r -> late(r, now)).count(), average(own));
        }).toList());
        return result;
    }

    private static boolean open(Row r) { return !r.status.equals("resolved") && !r.status.equals("closed"); }
    private static boolean late(Row r, OffsetDateTime now) { return open(r) && r.dueAt.isBefore(now); }

    /** Days from the report to the solution. */
    private static Double average(List<Row> rows) {
        var d = rows.stream().filter(r -> r.resolvedAt != null).mapToDouble(r -> Duration.between(r.createdAt, r.resolvedAt).toMinutes() / 1440.0).average();
        return d.isPresent() ? d.getAsDouble() : null;
    }
}
