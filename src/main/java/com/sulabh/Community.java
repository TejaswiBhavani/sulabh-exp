package com.sulabh;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Suggestions people can support and discuss, and campaigns run by NGOs. Anyone can read them. */
@RestController
@RequestMapping("/api")
class Community {
    private static final List<String> STATUSES = List.of("active", "review", "implemented", "rejected");
    private static final String SUGGESTION = """
        select s.id, s.user_id, u.name as author, s.title, s.description, s.category, s.status, s.created_at,
               (select count(*) from supports x where x.suggestion_id = s.id) as supports,
               (select count(*) from comments x where x.suggestion_id = s.id) as comments,
               exists (select 1 from supports x where x.suggestion_id = s.id and x.user_id = ?) as supported
        from suggestions s join users u on u.id = s.user_id
        """;
    private static final String CAMPAIGN = """
        select c.id, c.user_id, u.name as author, c.title, c.description, c.goal, c.closed, c.created_at,
               (select count(*) from members x where x.campaign_id = c.id) as members,
               exists (select 1 from members x where x.campaign_id = c.id and x.user_id = ?) as joined
        from campaigns c join users u on u.id = c.user_id
        """;

    private final JdbcClient db;
    private final Limits limits;
    private final Notices notices;

    Community(JdbcClient db, Limits limits, Notices notices) {
        this.db = db;
        this.limits = limits;
        this.notices = notices;
    }

    record Suggestion(long id, long userId, String author, String title, String description, String category, String status, OffsetDateTime createdAt, long supports, long comments, boolean supported) {}
    record Comment(long id, long userId, String author, String role, String body, OffsetDateTime createdAt) {}
    record NewSuggestion(@NotBlank @Size(min = 5, max = 120) String title, @NotBlank @Size(min = 20, max = 4000) String description, @NotBlank String category) {}
    record Text(@NotBlank @Size(max = 1000) String body) {}
    record Status(@NotBlank String status) {}
    record Campaign(long id, long userId, String author, String title, String description, int goal, boolean closed, OffsetDateTime createdAt, long members, boolean joined) {}
    record Post(String body, OffsetDateTime createdAt) {}
    record NewCampaign(@NotBlank @Size(min = 5, max = 120) String title, @NotBlank @Size(min = 20, max = 4000) String description, @Min(1) @Max(1_000_000) int goal) {}

    private static long space(Object who) { return who instanceof Me me ? me.spaceId() : 1; }
    private static long id(Object who) { return who instanceof Me me ? me.id() : 0; }

    @GetMapping("/suggestions")
    public List<Suggestion> suggestions(@AuthenticationPrincipal Object who, @RequestParam(defaultValue = "") String category, @RequestParam(defaultValue = "") String status,
                                        @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "") String sort) {
        var args = new ArrayList<Object>(List.of(id(who), space(who)));
        String where = " where s.space_id = ?";
        if (!category.isEmpty()) { where += " and s.category = ?"; args.add(category); }
        if (!status.isEmpty()) { where += " and s.status = ?"; args.add(status); }
        if (!search.isBlank()) {
            where += " and (lower(s.title) like ? escape '!' or lower(s.description) like ? escape '!')";
            String like = "%" + search.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            args.addAll(List.of(like, like));
        }
        return db.sql(SUGGESTION + where + (sort.equals("popular") ? " order by supports desc, s.id desc" : " order by s.created_at desc, s.id desc") + " limit 200").params(args).query(Suggestion.class).list();
    }

    @PostMapping("/suggestions")
    public Map<String, Long> suggest(@AuthenticationPrincipal Me me, @Valid @RequestBody NewSuggestion in) {
        limits.hit("suggest " + me.id(), 10, 60);
        return Map.of("id", addSuggestion(me.spaceId(), me.id(), in.title, in.description, Me.category(in.category), "active", OffsetDateTime.now()));
    }

    long addSuggestion(long space, long user, String title, String text, String category, String status, OffsetDateTime at) {
        return Db.insert(db.sql("insert into suggestions (space_id, user_id, title, description, category, status, created_at) values (?,?,?,?,?,?,?)")
            .params(space, user, title.strip(), text.strip(), category, status, at));
    }

    private Suggestion suggestion(Object who, long id) {
        return db.sql(SUGGESTION + " where s.space_id = ? and s.id = ?").params(id(who), space(who), id).query(Suggestion.class).optional().orElseThrow(Problem::notFound);
    }

    @GetMapping("/suggestions/{id}")
    public Map<String, Object> suggestionWithComments(@AuthenticationPrincipal Object who, @PathVariable long id) {
        return Map.of("suggestion", suggestion(who, id), "comments", db.sql("""
            select c.id, c.user_id, u.name as author, u.role, c.body, c.created_at from comments c join users u on u.id = c.user_id
            where c.suggestion_id = ? order by c.id""").param(id).query(Comment.class).list());
    }

    @PutMapping("/suggestions/{id}/support")
    public void support(@AuthenticationPrincipal Me me, @PathVariable long id) {
        suggestion(me, id);
        try {
            db.sql("insert into supports (suggestion_id, user_id) values (?,?)").params(id, me.id()).update();
        } catch (DuplicateKeyException e) {
            // already supported
        }
    }

    @DeleteMapping("/suggestions/{id}/support")
    public void unsupport(@AuthenticationPrincipal Me me, @PathVariable long id) {
        db.sql("delete from supports where suggestion_id = ? and user_id = ?").params(id, me.id()).update();
    }

    @PutMapping("/suggestions/{id}/status")
    @Transactional
    public void status(@AuthenticationPrincipal Me me, @PathVariable long id, @Valid @RequestBody Status in) {
        me.mustBe("admin");
        if (!STATUSES.contains(in.status)) throw new Problem(400, "invalid");
        Suggestion s = suggestion(me, id);
        db.sql("update suggestions set status = ? where id = ?").params(in.status, id).update();
        if (s.userId != me.id() && !in.status.equals(s.status)) notices.add(s.userId, "suggestion", s.title, "/suggestions/" + id);
    }

    @DeleteMapping("/suggestions/{id}")
    public void deleteSuggestion(@AuthenticationPrincipal Me me, @PathVariable long id) {
        if (suggestion(me, id).userId != me.id()) me.mustBe("admin");
        db.sql("delete from suggestions where id = ?").param(id).update();
    }

    @PostMapping("/suggestions/{id}/comments")
    @Transactional
    public void comment(@AuthenticationPrincipal Me me, @PathVariable long id, @Valid @RequestBody Text in) {
        limits.hit("comment " + me.id(), 30, 60);
        Suggestion s = suggestion(me, id);
        db.sql("insert into comments (suggestion_id, user_id, body, created_at) values (?,?,?,?)").params(id, me.id(), in.body.strip(), OffsetDateTime.now()).update();
        if (s.userId != me.id()) notices.add(s.userId, "comment", s.title, "/suggestions/" + id);
    }

    @DeleteMapping("/suggestions/{id}/comments/{comment}")
    public void deleteComment(@AuthenticationPrincipal Me me, @PathVariable long id, @PathVariable long comment) {
        suggestion(me, id);
        int n = db.sql("delete from comments where id = ? and suggestion_id = ? and (user_id = ? or ?)").params(comment, id, me.id(), me.admin()).update();
        if (n == 0) throw Problem.notFound();
    }

    @GetMapping("/campaigns")
    public List<Campaign> campaigns(@AuthenticationPrincipal Object who) {
        return db.sql(CAMPAIGN + " where c.space_id = ? order by c.closed, c.created_at desc limit 100").params(id(who), space(who)).query(Campaign.class).list();
    }

    @PostMapping("/campaigns")
    public Map<String, Long> newCampaign(@AuthenticationPrincipal Me me, @Valid @RequestBody NewCampaign in) {
        me.mustBe("ngo");
        limits.hit("campaign " + me.id(), 10, 60);
        return Map.of("id", addCampaign(me.spaceId(), me.id(), in.title, in.description, in.goal, OffsetDateTime.now()));
    }

    long addCampaign(long space, long user, String title, String text, int goal, OffsetDateTime at) {
        return Db.insert(db.sql("insert into campaigns (space_id, user_id, title, description, goal, created_at) values (?,?,?,?,?,?)").params(space, user, title.strip(), text.strip(), goal, at));
    }

    private Campaign campaign(Object who, long id) {
        return db.sql(CAMPAIGN + " where c.space_id = ? and c.id = ?").params(id(who), space(who), id).query(Campaign.class).optional().orElseThrow(Problem::notFound);
    }

    @GetMapping("/campaigns/{id}")
    public Map<String, Object> campaignWithPosts(@AuthenticationPrincipal Object who, @PathVariable long id) {
        return Map.of("campaign", campaign(who, id), "posts", db.sql("select body, created_at from posts where campaign_id = ? order by id desc").param(id).query(Post.class).list());
    }

    @PutMapping("/campaigns/{id}/member")
    public void join(@AuthenticationPrincipal Me me, @PathVariable long id) {
        if (campaign(me, id).closed) throw new Problem(409, "changed");
        try {
            db.sql("insert into members (campaign_id, user_id) values (?,?)").params(id, me.id()).update();
        } catch (DuplicateKeyException e) {
            // already joined
        }
    }

    @DeleteMapping("/campaigns/{id}/member")
    public void leave(@AuthenticationPrincipal Me me, @PathVariable long id) {
        db.sql("delete from members where campaign_id = ? and user_id = ?").params(id, me.id()).update();
    }

    @PostMapping("/campaigns/{id}/posts")
    @Transactional
    public void post(@AuthenticationPrincipal Me me, @PathVariable long id, @Valid @RequestBody Text in) {
        Campaign c = campaign(me, id);
        if (c.userId != me.id()) throw Problem.forbidden();
        if (c.closed) throw new Problem(409, "changed");
        limits.hit("post " + me.id(), 20, 60);
        db.sql("insert into posts (campaign_id, body, created_at) values (?,?,?)").params(id, in.body.strip(), OffsetDateTime.now()).update();
        for (long member : db.sql("select user_id from members where campaign_id = ? and user_id <> ?").params(id, me.id()).query(Long.class).list())
            notices.add(member, "campaign", c.title, "/campaigns/" + id);
    }

    @PostMapping("/campaigns/{id}/close")
    public void close(@AuthenticationPrincipal Me me, @PathVariable long id) {
        if (campaign(me, id).userId != me.id()) me.mustBe("admin");
        db.sql("update campaigns set closed = true where id = ?").param(id).update();
    }
}
