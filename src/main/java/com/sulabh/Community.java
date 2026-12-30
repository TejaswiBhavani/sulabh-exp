package com.sulabh;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** Suggestions people can support and discuss, and campaigns run by NGOs. Anyone can read them. */
@RestController
@RequestMapping("/api")
class Community {
    private static final List<String> STATUSES = List.of("active", "review", "implemented", "rejected");
    private static final String SUGGESTION = """
        select s.id, s.user_id, u.name as author, s.title, s.description, s.category, s.status, s.created_at, s.updated_at,
               (select count(*) from supports x where x.suggestion_id = s.id) as supports,
               (select count(*) from comments x where x.suggestion_id = s.id) as comments,
               exists (select 1 from supports x where x.suggestion_id = s.id and x.user_id = ?) as supported
        from suggestions s join users u on u.id = s.user_id
        """;
    private static final String CAMPAIGN = """
        select c.id, c.code, c.user_id, u.name as author, c.title, c.description, c.category, c.audience, c.goals, c.starts_on, c.ends_on, c.is_public, c.closed, c.created_at,
               (select count(*) from members x where x.campaign_id = c.id) as members,
               (select count(*) from hearts x where x.campaign_id = c.id) as hearts,
               (select min(x.id) from files x where x.campaign_id = c.id) as image,
               exists (select 1 from members x where x.campaign_id = c.id and x.user_id = ?) as joined,
               exists (select 1 from hearts x where x.campaign_id = c.id and x.user_id = ?) as hearted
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

    record Suggestion(long id, long userId, String author, String title, String description, String category, String status, OffsetDateTime createdAt, OffsetDateTime updatedAt, long supports, long comments, boolean supported) {}
    record Comment(long id, long userId, String author, String role, String body, OffsetDateTime createdAt) {}
    record NewSuggestion(@NotBlank @Size(min = 5, max = 120) String title, @NotBlank @Size(min = 20, max = 4000) String description, @NotBlank String category) {}
    record Text(@NotBlank @Size(max = 1000) String body) {}
    record Status(@NotBlank String status) {}
    record Campaign(long id, String code, long userId, String author, String title, String description, String category, String audience, String goals, LocalDate startsOn, LocalDate endsOn,
                    boolean isPublic, boolean closed, OffsetDateTime createdAt, long members, long hearts, Long image, boolean joined, boolean hearted) {}
    record Post(long id, long userId, String author, String body, OffsetDateTime createdAt) {}
    record EditCampaign(@NotBlank @Size(min = 5, max = 120) String title, @NotBlank @Size(min = 20, max = 4000) String description, @NotBlank String category, @NotBlank @Size(max = 200) String audience,
                        @NotBlank @Size(max = 2000) String goals, @NotNull LocalDate startsOn, @NotNull LocalDate endsOn, boolean isPublic) {}
    record Member(long id, String name, String username, long campaigns, OffsetDateTime joinedAt) {}
    record Activity(String kind, String person, String title, OffsetDateTime createdAt) {}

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
        return db.sql(SUGGESTION + where + (sort.equals("popular") ? " order by supports desc, s.id desc" : " order by s.created_at desc, s.id desc") + " limit 500").params(args).query(Suggestion.class).list();
    }

    @PostMapping("/suggestions")
    public Map<String, Long> suggest(@AuthenticationPrincipal Me me, @Valid @RequestBody NewSuggestion in) {
        limits.hit("suggest " + me.id(), 10, 60);
        return Map.of("id", addSuggestion(me.spaceId(), me.id(), in.title, in.description, Me.category(in.category), "active", OffsetDateTime.now()));
    }

    long addSuggestion(long space, long user, String title, String text, String category, String status, OffsetDateTime at) {
        return Db.insert(db.sql("insert into suggestions (space_id, user_id, title, description, category, status, created_at, updated_at) values (?,?,?,?,?,?,?,?)")
            .params(space, user, title.strip(), text.strip(), category, status, at, at));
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
        db.sql("update suggestions set status = ?, updated_at = ? where id = ?").params(in.status, OffsetDateTime.now(), id).update();
        if (s.userId != me.id() && !in.status.equals(s.status)) notices.add(s.userId, "suggestion", s.title, "/suggestion/" + id);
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
        if (s.userId != me.id()) notices.add(s.userId, "comment", s.title, "/suggestion/" + id);
    }

    @PutMapping("/suggestions/{id}/comments/{comment}")
    public void editComment(@AuthenticationPrincipal Me me, @PathVariable long id, @PathVariable long comment, @Valid @RequestBody Text in) {
        suggestion(me, id);
        if (db.sql("update comments set body = ? where id = ? and suggestion_id = ? and user_id = ?").params(in.body.strip(), comment, id, me.id()).update() == 0) throw Problem.notFound();
    }

    @DeleteMapping("/suggestions/{id}/comments/{comment}")
    public void deleteComment(@AuthenticationPrincipal Me me, @PathVariable long id, @PathVariable long comment) {
        suggestion(me, id);
        int n = db.sql("delete from comments where id = ? and suggestion_id = ? and (user_id = ? or ?)").params(comment, id, me.id(), me.admin()).update();
        if (n == 0) throw Problem.notFound();
    }

    /** The public campaigns, and for an NGO also its own private ones. */
    @GetMapping("/campaigns")
    public List<Campaign> campaigns(@AuthenticationPrincipal Object who, @RequestParam(defaultValue = "false") boolean mine) {
        return db.sql(CAMPAIGN + " where c.space_id = ? and (c.user_id = ? or c.is_public and ?) order by c.closed, c.created_at desc limit 200")
            .params(id(who), id(who), space(who), id(who), !mine).query(Campaign.class).list();
    }

    @PostMapping("/campaigns")
    public Map<String, String> newCampaign(@AuthenticationPrincipal Me me, @Valid @RequestBody EditCampaign in) {
        me.mustBe("ngo");
        limits.hit("campaign " + me.id(), 10, 60);
        String code = Accounts.code(10);
        addCampaign(me.spaceId(), me.id(), code, in, OffsetDateTime.now());
        return Map.of("code", code);
    }

    long addCampaign(long space, long user, String code, EditCampaign in, OffsetDateTime at) {
        check(in);
        return Db.insert(db.sql("insert into campaigns (space_id, user_id, code, title, description, category, audience, goals, starts_on, ends_on, is_public, created_at) values (?,?,?,?,?,?,?,?,?,?,?,?)")
            .params(space, user, code, in.title.strip(), in.description.strip(), in.category, in.audience.strip(), in.goals.strip(), in.startsOn, in.endsOn, in.isPublic, at));
    }

    private static void check(EditCampaign in) {
        Me.category(in.category);
        if (in.endsOn.isBefore(in.startsOn)) throw new Problem(400, "dates");
    }

    /** Whoever has the link can open a private campaign, because its code cannot be guessed. */
    private Campaign campaign(Object who, String code) {
        return db.sql(CAMPAIGN + " where c.space_id = ? and c.code = ?").params(id(who), id(who), space(who), code).query(Campaign.class).optional().orElseThrow(Problem::notFound);
    }

    private Campaign own(Me me, String code) {
        Campaign c = campaign(me, code);
        if (c.userId != me.id()) throw Problem.forbidden();
        return c;
    }

    private Campaign open(Me me, String code) {
        Campaign c = campaign(me, code);
        if (c.closed) throw new Problem(409, "changed");
        return c;
    }

    @GetMapping("/campaigns/{code}")
    public Map<String, Object> campaignWithPosts(@AuthenticationPrincipal Object who, @PathVariable String code) {
        Campaign c = campaign(who, code);
        return Map.of("campaign", c, "images", db.sql("select id from files where campaign_id = ? order by id").param(c.id).query(Long.class).list(),
            "posts", db.sql("select p.id, p.user_id, u.name as author, p.body, p.created_at from posts p join users u on u.id = p.user_id where p.campaign_id = ? order by p.id desc limit 200")
                .param(c.id).query(Post.class).list());
    }

    @PutMapping("/campaigns/{code}")
    public void editCampaign(@AuthenticationPrincipal Me me, @PathVariable String code, @Valid @RequestBody EditCampaign in) {
        Campaign c = own(me, code);
        check(in);
        db.sql("update campaigns set title = ?, description = ?, category = ?, audience = ?, goals = ?, starts_on = ?, ends_on = ?, is_public = ? where id = ?")
            .params(in.title.strip(), in.description.strip(), in.category, in.audience.strip(), in.goals.strip(), in.startsOn, in.endsOn, in.isPublic, c.id).update();
    }

    @PostMapping("/campaigns/{code}/images")
    @Transactional
    public void addImage(@AuthenticationPrincipal Me me, @PathVariable String code, @RequestParam MultipartFile file) throws IOException {
        limits.hit("file " + me.id(), 40, 60);
        Campaign c = own(me, code);
        if (db.sql("select count(*) from files where campaign_id = ?").param(c.id).query(Long.class).single() >= 3) throw new Problem(400, "fileCount");
        Files.add(db, null, null, c.id, false, file, true);
    }

    @GetMapping("/campaigns/{code}/images/{id}")
    public ResponseEntity<byte[]> image(@AuthenticationPrincipal Object who, @PathVariable String code, @PathVariable long id) {
        return Files.get(db, "campaign_id", campaign(who, code).id, id);
    }

    @DeleteMapping("/campaigns/{code}/images/{id}")
    public void deleteImage(@AuthenticationPrincipal Me me, @PathVariable String code, @PathVariable long id) {
        db.sql("delete from files where id = ? and campaign_id = ?").params(id, own(me, code).id).update();
    }

    @PutMapping("/campaigns/{code}/member")
    public void join(@AuthenticationPrincipal Me me, @PathVariable String code) {
        try {
            db.sql("insert into members (campaign_id, user_id, joined_at) values (?,?,?)").params(open(me, code).id, me.id(), OffsetDateTime.now()).update();
        } catch (DuplicateKeyException e) {
            // already joined
        }
    }

    @DeleteMapping("/campaigns/{code}/member")
    public void leave(@AuthenticationPrincipal Me me, @PathVariable String code) {
        db.sql("delete from members where campaign_id = ? and user_id = ?").params(campaign(me, code).id, me.id()).update();
    }

    @PutMapping("/campaigns/{code}/heart")
    public void heart(@AuthenticationPrincipal Me me, @PathVariable String code) {
        try {
            db.sql("insert into hearts (campaign_id, user_id) values (?,?)").params(open(me, code).id, me.id()).update();
        } catch (DuplicateKeyException e) {
            // already supported
        }
    }

    @DeleteMapping("/campaigns/{code}/heart")
    public void unheart(@AuthenticationPrincipal Me me, @PathVariable String code) {
        db.sql("delete from hearts where campaign_id = ? and user_id = ?").params(campaign(me, code).id, me.id()).update();
    }

    /** Anyone signed in can join the discussion. What the organizer writes reaches every member. */
    @PostMapping("/campaigns/{code}/posts")
    @Transactional
    public void post(@AuthenticationPrincipal Me me, @PathVariable String code, @Valid @RequestBody Text in) {
        Campaign c = open(me, code);
        limits.hit("post " + me.id(), 20, 60);
        db.sql("insert into posts (campaign_id, user_id, body, created_at) values (?,?,?,?)").params(c.id, me.id(), in.body.strip(), OffsetDateTime.now()).update();
        if (c.userId != me.id()) notices.add(c.userId, "campaign", c.title, "/ngo/campaign/" + code);
        else for (long member : db.sql("select user_id from members where campaign_id = ? and user_id <> ?").params(c.id, me.id()).query(Long.class).list())
            notices.add(member, "campaign", c.title, "/ngo/campaign/" + code);
    }

    @DeleteMapping("/campaigns/{code}/posts/{id}")
    public void deletePost(@AuthenticationPrincipal Me me, @PathVariable String code, @PathVariable long id) {
        Campaign c = campaign(me, code);
        if (db.sql("delete from posts where id = ? and campaign_id = ? and (user_id = ? or ?)").params(id, c.id, me.id(), me.admin() || c.userId == me.id()).update() == 0) throw Problem.notFound();
    }

    @PostMapping("/campaigns/{code}/close")
    public void close(@AuthenticationPrincipal Me me, @PathVariable String code) {
        Campaign c = campaign(me, code);
        if (c.userId != me.id()) me.mustBe("admin");
        db.sql("update campaigns set closed = true where id = ?").param(c.id).update();
    }

    /** What an NGO's dashboard shows besides its campaigns: the people who joined, their suggestions and what happened lately. */
    @GetMapping("/ngo")
    public Map<String, Object> ngo(@AuthenticationPrincipal Me me) {
        me.mustBe("ngo");
        String joined = "select m.user_id from members m join campaigns c on c.id = m.campaign_id where c.user_id = ?";
        return Map.of(
            "members", db.sql("""
                select u.id, u.name, u.username, count(*) as campaigns, min(m.joined_at) as joined_at from members m join campaigns c on c.id = m.campaign_id join users u on u.id = m.user_id
                where c.user_id = ? group by u.id, u.name, u.username order by min(m.joined_at) desc limit 500""").param(me.id()).query(Member.class).list(),
            "suggestions", db.sql(SUGGESTION + " where s.space_id = ? and (s.user_id = ? or s.user_id in (" + joined + ")) order by s.created_at desc limit 200")
                .params(me.id(), me.spaceId(), me.id(), me.id()).query(Suggestion.class).list(),
            "activity", db.sql("""
                select * from (
                  select 'joined' as kind, u.name as person, c.title, m.joined_at as created_at from members m join campaigns c on c.id = m.campaign_id join users u on u.id = m.user_id where c.user_id = ?
                  union all select 'posted', u.name, c.title, p.created_at from posts p join campaigns c on c.id = p.campaign_id join users u on u.id = p.user_id where c.user_id = ?
                  union all select 'created', u.name, c.title, c.created_at from campaigns c join users u on u.id = c.user_id where c.user_id = ?
                ) x order by created_at desc limit 10""").params(me.id(), me.id(), me.id()).query(Activity.class).list());
    }

    @DeleteMapping("/ngo/members/{id}")
    public void removeMember(@AuthenticationPrincipal Me me, @PathVariable long id) {
        me.mustBe("ngo");
        db.sql("delete from members where user_id = ? and campaign_id in (select id from campaigns where user_id = ?)").params(id, me.id()).update();
    }
}
