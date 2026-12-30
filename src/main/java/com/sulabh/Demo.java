package com.sulabh;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Gives a visitor a private community with invented people and complaints, where they can take any role. It is deleted after a day. */
@RestController
class Demo {
    private final JdbcClient db;
    private final Accounts accounts;
    private final Complaints complaints;
    private final Community community;
    private final Notices notices;
    private final Limits limits;

    Demo(JdbcClient db, Accounts accounts, Complaints complaints, Community community, Notices notices, Limits limits) {
        this.db = db;
        this.accounts = accounts;
        this.complaints = complaints;
        this.community = community;
        this.notices = notices;
        this.limits = limits;
    }

    record Role(String role) {}
    private record Sample(String category, String priority, int daysAgo, int resolvedAfter, String state, String subject, String text, String place, String answer) {}

    @PostMapping("/api/demo")
    @Transactional
    public void enter(@AuthenticationPrincipal Object who, @RequestBody Role in, HttpServletRequest q, HttpServletResponse r) {
        if (!Me.ROLES.contains(in.role)) throw new Problem(400, "invalid");
        long space;
        if (who instanceof Me me) {
            if (!me.demo()) throw Problem.forbidden();
            space = me.spaceId();
            db.sql("delete from sessions where token_hash = ?").param(Accounts.sha(Security.token(q))).update();
        } else {
            limits.hit("demo " + q.getRemoteAddr(), 20, 60);
            if (db.sql("select count(*) from spaces where demo").query(Long.class).single() >= 500) throw new Problem(429, "tooMany");
            space = create();
        }
        accounts.start(db.sql("select min(id) from users where space_id = ? and role = ?").params(space, in.role).query(Long.class).single(), true, q, r);
    }

    private long create() {
        OffsetDateTime now = OffsetDateTime.now();
        long space = Db.insert(db.sql("insert into spaces (demo, created_at, expires_at) values (true, ?, ?)").params(now, now.plusDays(1)));
        long citizen = accounts.add(space, "asha@demo.example", "asha", "Asha", "Rao", null, "citizen", null, null, null);
        long neighbour = accounts.add(space, "imran@demo.example", "imran", "Imran", "Khan", null, "citizen", null, null, null);
        long officer = accounts.add(space, "ravi@demo.example", "ravi", "Ravi", "Kumar", null, "officer", "sanitation", null, null);
        long roads = accounts.add(space, "meena@demo.example", "meena", "Meena", "Iyer", null, "officer", "infrastructure", null, null);
        accounts.add(space, "admin@demo.example", "admin", "Lakshmi", "Nair", null, "admin", null, null, null);
        long ngo = accounts.add(space, "ngo@demo.example", "ngo", "Clean Lakes", "Trust", null, "ngo", null, null, null);

        int i = 0;
        for (Sample s : SAMPLES) {
            OffsetDateTime made = now.minusDays(s.daysAgo).minusHours(3 + i % 5);
            long by = i++ % 2 == 0 ? citizen : neighbour, staff = s.category.equals("sanitation") ? officer : roads;
            String code = "SUL" + Accounts.code(8);
            long id = complaints.insert(space, code, by, s.category, s.subject, s.text, s.place, null, null, s.priority, made);
            complaints.event(id, by, "citizen", "created", null, null, made);
            if (s.state.equals("pending")) continue;
            if (!s.state.equals("late")) complaints.event(id, staff, "officer", "started", null, null, made.plusHours(9));
            OffsetDateTime end = made.plusDays(s.resolvedAfter);
            switch (s.state) {
                case "inProgress" -> db.sql("update complaints set status = 'inProgress', officer_id = ?, updated_at = ? where id = ?").params(staff, made.plusHours(9), id).update();
                case "late" -> {
                    OffsetDateTime due = made.plusDays(Complaints.DAYS.get(s.priority));
                    db.sql("update complaints set status = 'escalated', updated_at = ? where id = ?").params(due, id).update();
                    complaints.event(id, null, "system", "escalated", null, null, due);
                }
                default -> {
                    boolean closed = s.state.equals("closed");
                    complaints.event(id, staff, "officer", "resolved", null, s.answer, end);
                    db.sql("update complaints set status = ?, officer_id = ?, resolved_at = ?, updated_at = ? where id = ?").params(s.state, staff, end, end, id).update();
                    if (closed) {
                        int rating = i % 3 == 0 ? 4 : 5;
                        db.sql("update complaints set rating = ? where id = ?").params(rating, id).update();
                        complaints.event(id, by, "citizen", "accepted", "" + rating, null, end.plusHours(5));
                    } else {
                        notices.add(by, "resolved", s.subject, "/complaint/" + code);
                    }
                }
            }
        }

        long bins = community.addSuggestion(space, neighbour, "Separate bins for wet and dry waste", "Every street corner has one bin and everything goes in it. Two bins with clear pictures would make sorting easy for everyone.", "sanitation", "review", now.minusDays(12));
        long lights = community.addSuggestion(space, citizen, "Solar lights for the park path", "The path by the lake is dark after seven, so people stop walking there. Solar lights would not need any new wiring.", "infrastructure", "active", now.minusDays(5));
        community.addSuggestion(space, neighbour, "Show bus times at the stop", "A printed timetable at each stop, updated twice a year, would already help a lot of people.", "transportation", "implemented", now.minusDays(48));
        for (long[] pair : new long[][] {{bins, citizen}, {bins, officer}, {bins, ngo}, {lights, neighbour}})
            db.sql("insert into supports (suggestion_id, user_id) values (?,?)").params(pair[0], pair[1]).update();
        db.sql("insert into comments (suggestion_id, user_id, body, created_at) values (?,?,?,?)").params(bins, ngo, "We can print the pictures for the first twenty bins.", now.minusDays(9)).update();

        long lake = community.addCampaign(space, ngo, Accounts.code(10), new Community.EditCampaign("Clean the lake shore together",
            "We meet every second Sunday at seven in the morning and collect plastic along the shore. Gloves and bags are provided.", "sanitation", "Families and students who live near the lake",
            "Keep two kilometres of the shore free of plastic, and set up four more bins.", now.minusDays(20).toLocalDate(), now.plusDays(70).toLocalDate(), true), now.minusDays(20));
        db.sql("insert into members (campaign_id, user_id, joined_at) values (?,?,?)").params(lake, neighbour, now.minusDays(15)).update();
        db.sql("insert into members (campaign_id, user_id, joined_at) values (?,?,?)").params(lake, roads, now.minusDays(3)).update();
        db.sql("insert into hearts (campaign_id, user_id) values (?,?)").params(lake, neighbour).update();
        db.sql("insert into posts (campaign_id, user_id, body, created_at) values (?,?,?,?)").params(lake, ngo, "Forty bags filled last Sunday. Thank you! We continue from the boat house next time.", now.minusDays(6)).update();
        return space;
    }

    private static final List<Sample> SAMPLES = List.of(
        new Sample("sanitation", "high", 1, 0, "pending", "Garbage not collected for a week", "The bins on our street have not been emptied since last Monday. They are overflowing and dogs are spreading the waste.", "Street 4, Lake View Colony", null),
        new Sample("infrastructure", "medium", 3, 0, "inProgress", "Deep pothole near the school gate", "There is a deep pothole right in front of the school gate. Two children fell off their bicycles this week.", "Government High School, Main Road", null),
        new Sample("sanitation", "medium", 4, 0, "inProgress", "Blocked drain is flooding the lane", "Water from the drain runs over the lane every morning, and people have to walk through it to reach the bus stop.", "Lane 2, behind the market", null),
        new Sample("utilities", "urgent", 4, 0, "late", "No water supply since Friday", "The whole building has had no running water since Friday. We are buying water from a tanker every day.", "Sai Residency, Block B", null),
        new Sample("sanitation", "high", 9, 3, "resolved", "Public toilet has no water", "The public toilet at the bus stand has had no water for days and cannot be used.", "Central bus stand", "The pump was replaced and the tank is full again."),
        new Sample("infrastructure", "low", 15, 8, "resolved", "Broken bench in the park", "One bench in the park has a broken seat with a sharp edge.", "Nehru Park, east side", "The seat was replaced today."),
        new Sample("transportation", "medium", 27, 6, "closed", "Bus 18 does not stop at our stop", "Drivers of bus 18 often pass the stop without stopping in the morning, even when people are waiting.", "Temple Street stop", "All drivers on the route were reminded, and an inspector checks the stop this week."),
        new Sample("sanitation", "medium", 38, 4, "closed", "Waste burned in the open plot", "Somebody burns waste in the empty plot every evening and the smoke enters the houses.", "Plot 21, Gandhi Nagar", "The plot was cleared and a warning board was put up."),
        new Sample("utilities", "high", 52, 2, "closed", "Street lights not working", "Six street lights in a row have been off for two weeks, and the road is very dark.", "Station Road", "The fuse box was repaired and all six lights work."),
        new Sample("publicServices", "low", 66, 12, "closed", "Long queue for certificates", "Only one counter is open for certificates and the wait is more than three hours.", "Ward office 7", "A second counter now opens every Monday and Thursday."),
        new Sample("infrastructure", "high", 83, 5, "closed", "Loose manhole cover", "The manhole cover moves when a vehicle drives over it. Someone could fall in.", "Crossing near the clinic", "The cover and its frame were replaced."),
        new Sample("sanitation", "low", 110, 9, "closed", "Stray waste around the lake", "Plastic bags and bottles collect along the shore after every weekend.", "Lake shore, near the boat house", "Two more bins were placed and the shore is cleaned every Monday."),
        new Sample("infrastructure", "medium", 138, 7, "closed", "Footpath tiles are missing", "Many tiles are missing from the footpath, and older people have to walk on the road.", "Market Road", "The missing tiles were laid again."));
}
