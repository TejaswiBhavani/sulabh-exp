package com.sulabh;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * A complaint goes pending -> inProgress -> resolved -> closed.
 * One that is not resolved by its due date becomes escalated and the administrators are told.
 */
@RestController
@RequestMapping("/api")
class Complaints {
    /** Days to resolve, by priority. */
    static final Map<String, Integer> DAYS = Map.of("urgent", 2, "high", 5, "medium", 10, "low", 20);
    /** What a change to each status is called in the history. */
    private static final Map<String, String> KINDS = Map.of("pending", "reset", "inProgress", "started", "resolved", "resolved", "escalated", "escalated", "closed", "closed");
    private static final int PAGE = 20;

    private static final String SELECT = """
        select c.id, c.code, c.user_id, c.officer_id, c.category, c.department, c.subject, c.description, c.location, c.lat, c.lng, c.priority, c.status,
               c.created_at, c.updated_at, c.due_at, c.resolved_at, c.rating, c.feedback, u.name as citizen, u.phone, o.name as officer
        from complaints c join users u on u.id = c.user_id left join users o on o.id = c.officer_id
        """;

    private final JdbcClient db;
    private final Limits limits;
    private final Notices notices;

    Complaints(JdbcClient db, Limits limits, Notices notices) {
        this.db = db;
        this.limits = limits;
        this.notices = notices;
    }

    record Complaint(long id, String code, long userId, Long officerId, String category, String department, String subject, String description, String location,
                     Double lat, Double lng, String priority, String status, OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime dueAt,
                     OffsetDateTime resolvedAt, Integer rating, String feedback, String citizen, String phone, String officer) {}
    record Event(long id, String actor, String person, String kind, String detail, String message, OffsetDateTime createdAt) {}
    record File(long id, Long eventId, boolean byStaff, String name, String type) {}
    record Full(Complaint complaint, List<Event> events, List<File> files, boolean mine, boolean handles) {}
    record New(@NotBlank String category, @NotBlank @Size(min = 5, max = 120) String subject, @NotBlank @Size(min = 20, max = 4000) String description,
               @NotBlank @Size(min = 3, max = 200) String location, @Min(-90) @Max(90) Double lat, @Min(-180) @Max(180) Double lng, @NotBlank String priority) {}
    record Act(@NotBlank String action, @Size(max = 2000) String message, String status, String department, @Min(1) @Max(5) Integer rating) {}

    @PostMapping("/complaints")
    @Transactional
    public Map<String, Object> create(@AuthenticationPrincipal Me me, @Valid @RequestBody New in) {
        limits.hit("complaint " + me.id(), 20, 60);
        if (!DAYS.containsKey(in.priority)) throw new Problem(400, "invalid");
        String code = "SUL" + Accounts.code(8);
        long id = insert(me.spaceId(), code, me.id(), Me.category(in.category), in.subject.strip(), in.description.strip(), in.location.strip(), in.lat, in.lng, in.priority, OffsetDateTime.now());
        event(id, me.id(), "citizen", "created", null, null, OffsetDateTime.now());
        for (long officer : db.sql("select id from users where space_id = ? and active and role = 'officer' and department = ?").params(me.spaceId(), in.category).query(Long.class).list())
            notices.add(officer, "newComplaint", in.subject.strip(), "/complaint/" + code);
        return Map.of("code", code);
    }

    long insert(long space, String code, long user, String category, String subject, String text, String place, Double lat, Double lng, String priority, OffsetDateTime at) {
        return Db.insert(db.sql("""
            insert into complaints (space_id, code, user_id, category, department, subject, description, location, lat, lng, priority, status, created_at, updated_at, due_at)
            values (?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?)""")
            .params(Arrays.asList(space, code, user, category, category, subject, text, place, lat, lng, priority, at, at, at.plusDays(DAYS.get(priority)))));
    }

    void event(long complaint, Long user, String actor, String kind, String detail, String message, OffsetDateTime at) {
        db.sql("insert into events (complaint_id, user_id, actor, kind, detail, message, created_at) values (?,?,?,?,?,?,?)")
            .params(Arrays.asList(complaint, user, actor, kind, detail, message, at)).update();
    }

    /** Citizens and NGOs see their own complaints, officers their department's, administrators all. */
    @GetMapping("/complaints")
    public Map<String, Object> list(@AuthenticationPrincipal Me me, @RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String department,
                                    @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "false") boolean mine) {
        var args = new ArrayList<Object>();
        String where = visible(me, mine, args);
        var counts = new LinkedHashMap<String, Long>();
        db.sql("select c.status, count(*) from complaints c" + where + " group by c.status").params(args).query(rs -> { counts.put(rs.getString(1), rs.getLong(2)); });
        where += filter(status, department, search, args);
        long total = db.sql("select count(*) from complaints c" + where).params(args).query(Long.class).single();
        // For staff, what is most overdue comes first
        String order = !mine && (me.admin() || me.officer()) && !List.of("resolved", "closed").contains(status)
            ? " order by case when c.status in ('resolved','closed') then 1 else 0 end, case when c.status in ('resolved','closed') then null else c.due_at end, c.created_at desc, c.id desc" : " order by c.created_at desc, c.id desc";
        args.add(PAGE);
        args.add(PAGE * Math.max(0, Math.min(page, 100_000)));
        List<Complaint> items = db.sql(SELECT + where + order + " limit ? offset ?").params(args).query(Complaint.class).list();
        var latest = new LinkedHashMap<String, Event>();
        for (Complaint c : items) latest.put(c.code, events(c.id).getLast());
        return Map.of("items", items, "latest", latest, "total", total, "pageSize", PAGE, "counts", counts);
    }

    private static String visible(Me me, boolean mine, List<Object> args) {
        args.add(me.spaceId());
        if (me.admin() && !mine) return " where c.space_id = ?";
        args.add(me.officer() && !mine ? me.department() : (Object) me.id());
        return " where c.space_id = ?" + (me.officer() && !mine ? " and c.department = ?" : " and c.user_id = ?");
    }

    private static String filter(String status, String department, String search, List<Object> args) {
        String where = "";
        if (status.equals("open")) where += " and c.status in ('pending','inProgress','escalated')";
        else if (!status.isEmpty()) { where += " and c.status = ?"; args.add(status); }
        if (!department.isEmpty()) { where += " and c.department = ?"; args.add(department); }
        if (!search.isBlank()) {
            where += " and (lower(c.subject) like ? escape '!' or lower(c.location) like ? escape '!' or lower(c.code) like ? escape '!')";
            String like = "%" + search.strip().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            args.addAll(List.of(like, like, like));
        }
        return where;
    }

    @GetMapping("/complaints/{code}")
    public Full one(@AuthenticationPrincipal Me me, @PathVariable String code) {
        Complaint c = load(me, code);
        return new Full(c, events(c.id), db.sql("select id, event_id, by_staff, name, type from files where complaint_id = ? order by id").param(c.id).query(File.class).list(),
            c.userId == me.id(), me.handles(c.department));
    }

    private List<Event> events(long id) {
        return db.sql("select e.id, e.actor, u.name as person, e.kind, e.detail, e.message, e.created_at from events e left join users u on u.id = e.user_id where e.complaint_id = ? order by e.created_at, e.id").param(id).query(Event.class).list();
    }

    /** Somebody else's complaint looks the same as one that does not exist. */
    private Complaint load(Me me, String code) {
        Complaint c = db.sql(SELECT + " where c.space_id = ? and c.code = ?").params(me.spaceId(), normal(code)).query(Complaint.class).optional().orElseThrow(Problem::notFound);
        if (c.userId != me.id() && !me.handles(c.department)) throw Problem.notFound();
        return c;
    }

    private static String normal(String code) { return code.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""); }

    /** Anyone with the number can follow a complaint, without seeing who made it, where, or the photos. */
    @GetMapping("/track/{code}")
    public Map<String, Object> track(@PathVariable String code, HttpServletRequest q) {
        limits.hit("track " + q.getRemoteAddr(), 60, 10);
        Complaint c = db.sql(SELECT + " where c.code = ?").param(normal(code)).query(Complaint.class).optional().orElseThrow(Problem::notFound);
        var events = events(c.id).stream().map(e -> new Event(e.id, e.actor, null, e.kind, e.kind.equals("transferred") ? e.detail : null, null, e.createdAt)).filter(e -> !e.kind.equals("message")).toList();
        return Map.of("code", c.code, "category", c.category, "department", c.department, "status", c.status, "priority", c.priority,
            "createdAt", c.createdAt, "updatedAt", c.updatedAt, "dueAt", c.dueAt, "events", events);
    }

    @PostMapping("/complaints/{code}/act")
    @Transactional
    public void act(@AuthenticationPrincipal Me me, @PathVariable String code, @Valid @RequestBody Act in) {
        Complaint c = load(me, code);
        boolean mine = c.userId == me.id(), staff = me.handles(c.department);
        String message = Accounts.blankToNull(in.message);
        OffsetDateTime now = OffsetDateTime.now();
        switch (in.action) {
            // An update from the department: a message, usually with a new status
            case "update" -> {
                need(staff);
                if (message == null) throw new Problem(400, "sayWhat");
                String to = in.status == null ? c.status : in.status;
                if (!KINDS.containsKey(to)) throw new Problem(400, "invalid");
                // A closed complaint, and more time after a missed deadline, are decided by an administrator
                if (c.status.equals("closed") || c.status.equals("escalated") && List.of("pending", "inProgress").contains(to)) need(me.admin());
                String kind = to.equals(c.status) ? "message" : KINDS.get(to);
                move(c, to, me);
                if (!to.equals(c.status)) {
                    if (to.equals("resolved")) db.sql("update complaints set resolved_at = ? where id = ?").params(now, c.id).update();
                    else if (!to.equals("closed")) db.sql("update complaints set resolved_at = null, rating = null, feedback = null where id = ?").param(c.id).update();
                    if (!c.status.equals("pending") && List.of("pending", "inProgress").contains(to)) extend(c, now);
                }
                event(c.id, me.id(), me.role(), kind, null, message, now);
                if (!mine) notices.add(c.userId, kind, c.subject, link(c));
                if (kind.equals("escalated"))
                    for (long admin : db.sql("select id from users where space_id = ? and active and role = 'admin' and id <> ?").params(me.spaceId(), me.id()).query(Long.class).list())
                        notices.add(admin, "escalated", c.subject, link(c));
            }
            case "transfer" -> {
                need(staff);
                String to = Me.category(in.department);
                if (!open(c) || to.equals(c.department)) throw changed();
                db.sql("update complaints set department = ?, officer_id = null, updated_at = ? where id = ?").params(to, now, c.id).update();
                event(c.id, me.id(), me.role(), "transferred", to, message, now);
                for (long officer : db.sql("select id from users where space_id = ? and active and role = 'officer' and department = ?").params(me.spaceId(), to).query(Long.class).list())
                    notices.add(officer, "newComplaint", c.subject, link(c));
            }
            case "message" -> {
                if (message == null) throw new Problem(400, "sayWhat");
                if (c.status.equals("closed")) throw changed();
                limits.hit("message " + me.id(), 40, 60);
                boolean asCitizen = mine && !staff;
                event(c.id, me.id(), asCitizen ? "citizen" : me.role(), "message", null, message, now);
                db.sql("update complaints set updated_at = ? where id = ?").params(now, c.id).update();
                if (!mine) notices.add(c.userId, "message", c.subject, link(c));
                else if (c.officerId != null && c.officerId != me.id()) notices.add(c.officerId, "message", c.subject, link(c));
            }
            case "accept" -> {
                need(mine);
                if (in.rating == null) throw new Problem(400, "invalid");
                if (!c.status.equals("resolved")) throw changed();
                move(c, "closed", null);
                db.sql("update complaints set rating = ?, feedback = ? where id = ?").params(Arrays.asList(in.rating, message, c.id)).update();
                event(c.id, me.id(), "citizen", "accepted", in.rating.toString(), message, now);
                if (c.officerId != null) notices.add(c.officerId, "accepted", c.subject, link(c));
            }
            case "reopen" -> {
                need(mine);
                if (message == null) throw new Problem(400, "sayWhat");
                if (!c.status.equals("resolved")) throw changed();
                move(c, "inProgress", null);
                db.sql("update complaints set resolved_at = null where id = ?").param(c.id).update();
                extend(c, now);
                event(c.id, me.id(), "citizen", "reopened", null, message, now);
                if (c.officerId != null) notices.add(c.officerId, "reopened", c.subject, link(c));
            }
            case "withdraw" -> {
                need(mine);
                if (!open(c)) throw changed();
                move(c, "closed", null);
                event(c.id, me.id(), "citizen", "withdrawn", null, message, now);
            }
            default -> throw new Problem(400, "invalid");
        }
    }

    private static boolean open(Complaint c) { return List.of("pending", "inProgress", "escalated").contains(c.status); }
    private static void need(boolean allowed) { if (!allowed) throw Problem.forbidden(); }
    private static Problem changed() { return new Problem(409, "changed"); }
    private static String link(Complaint c) { return "/complaint/" + c.code; }

    /** Fails if somebody else changed the complaint in the meantime. */
    private void move(Complaint c, String to, Me officer) {
        int n = db.sql("update complaints set status = ?, updated_at = ?, officer_id = coalesce(?, officer_id) where id = ? and status = ?")
            .params(Arrays.asList(to, OffsetDateTime.now(), officer == null ? c.officerId : (Long) officer.id(), c.id, c.status)).update();
        if (n == 0) throw changed();
    }

    private void extend(Complaint c, OffsetDateTime now) {
        db.sql("update complaints set due_at = ? where id = ?").params(now.plusDays(DAYS.get(c.priority)), c.id).update();
    }

    @Scheduled(initialDelay = 30_000, fixedDelay = 600_000)
    @Transactional
    public void escalate() {
        OffsetDateTime now = OffsetDateTime.now();
        for (Complaint c : db.sql(SELECT + " where c.status in ('pending','inProgress') and c.due_at < ?").param(now).query(Complaint.class).list()) {
            if (db.sql("update complaints set status = 'escalated', updated_at = ? where id = ? and status = ?").params(now, c.id, c.status).update() == 0) continue;
            event(c.id, null, "system", "escalated", null, null, now);
            notices.add(c.userId, "escalated", c.subject, link(c));
            for (long admin : db.sql("select id from users where active and role = 'admin' and space_id = (select space_id from complaints where id = ?)").param(c.id).query(Long.class).list())
                notices.add(admin, "escalated", c.subject, link(c));
        }
    }

    @PostMapping("/complaints/{code}/files")
    @Transactional
    public void addFile(@AuthenticationPrincipal Me me, @PathVariable String code, @RequestParam MultipartFile file) throws IOException {
        limits.hit("file " + me.id(), 40, 60);
        Complaint c = load(me, code);
        boolean staff = me.handles(c.department) && c.userId != me.id();
        if (c.status.equals("closed") && !staff) throw changed();
        if (db.sql("select count(*) from files where complaint_id = ? and by_staff = ?").params(c.id, staff).query(Long.class).single() >= (staff ? 15 : 5)) throw new Problem(400, "fileCount");
        // Belongs to the last thing this person did, so the timeline can show it there
        Long event = db.sql("select max(id) from events where complaint_id = ? and user_id = ?").params(c.id, me.id()).query(Long.class).optional().orElse(null);
        Files.add(db, c.id, event, null, staff, file, false);
    }

    @GetMapping("/complaints/{code}/files/{id}")
    public ResponseEntity<byte[]> file(@AuthenticationPrincipal Me me, @PathVariable String code, @PathVariable long id) {
        return Files.get(db, "complaint_id", load(me, code).id, id);
    }

    record Line(String code, String subject, String category, String department, String priority, String status, OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime dueAt,
                OffsetDateTime resolvedAt, Integer rating, String feedback) {}

    /** What the dashboards and reports are counted from. Contains no names. */
    @GetMapping("/report")
    public List<Line> report(@AuthenticationPrincipal Me me, @RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to, @RequestParam(defaultValue = "") String category,
                             @RequestParam(defaultValue = "") String department, @RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String priority) {
        me.mustBe("officer", "admin");
        var args = new ArrayList<Object>();
        String where = visible(me, false, args) + filter(status, department, "", args);
        if (!category.isEmpty()) { where += " and c.category = ?"; args.add(category); }
        if (!priority.isEmpty()) { where += " and c.priority = ?"; args.add(priority); }
        try {
            if (!from.isEmpty()) { where += " and c.created_at >= ?"; args.add(LocalDate.parse(from).atStartOfDay(Stats.INDIA).toOffsetDateTime()); }
            if (!to.isEmpty()) { where += " and c.created_at < ?"; args.add(LocalDate.parse(to).plusDays(1).atStartOfDay(Stats.INDIA).toOffsetDateTime()); }
        } catch (java.time.format.DateTimeParseException e) {
            throw new Problem(400, "invalid");
        }
        return db.sql("select c.code, c.subject, c.category, c.department, c.priority, c.status, c.created_at, c.updated_at, c.due_at, c.resolved_at, c.rating, c.feedback from complaints c" + where
            + " order by c.created_at desc, c.id desc limit 20000").params(args).query(Line.class).list();
    }

    @GetMapping("/complaints.csv")
    public ResponseEntity<byte[]> csv(@AuthenticationPrincipal Me me, @RequestParam(defaultValue = "") String status, @RequestParam(defaultValue = "") String department,
                                      @RequestParam(defaultValue = "") String search) {
        me.mustBe("officer", "admin");
        var args = new ArrayList<Object>();
        String where = visible(me, false, args) + filter(status, department, search, args);
        var out = new StringBuilder("\ufeffNumber,Subject,Department,Priority,Status,Location,Submitted,Due,Resolved,Officer,Rating\r\n");
        for (Complaint c : db.sql(SELECT + where + " order by c.created_at desc limit 20000").params(args).query(Complaint.class).list())
            out.append(String.join(",", cell(c.code), cell(c.subject), cell(c.department), cell(c.priority), cell(c.status), cell(c.location), cell(c.createdAt.toLocalDate()),
                cell(c.dueAt.toLocalDate()), cell(c.resolvedAt == null ? "" : c.resolvedAt.toLocalDate()), cell(c.officer), cell(c.rating))).append("\r\n");
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("complaints.csv").build().toString()).body(out.toString().getBytes(StandardCharsets.UTF_8));
    }

    /** A leading apostrophe stops spreadsheets from running text as a formula. */
    private static String cell(Object value) {
        String s = value == null ? "" : value.toString();
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return '"' + s.replace("\"", "\"\"") + '"';
    }
}
