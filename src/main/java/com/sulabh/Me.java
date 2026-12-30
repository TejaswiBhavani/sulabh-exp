package com.sulabh;

import java.util.Set;

/** The person who is signed in. */
public record Me(long id, long spaceId, boolean demo, String email, String username, String firstName, String name, String phone, boolean emailUpdates, String role, String department) {
    static final Set<String> ROLES = Set.of("citizen", "officer", "admin", "ngo");
    static final Set<String> CATEGORIES = Set.of("sanitation", "infrastructure", "publicServices", "utilities", "transportation", "other");

    boolean admin() { return role.equals("admin"); }
    boolean officer() { return role.equals("officer"); }

    /** Officers handle one department, admins all of them. */
    boolean handles(String dept) { return admin() || officer() && dept.equals(department); }

    void mustBe(String... roles) {
        for (String r : roles) if (r.equals(role)) return;
        throw Problem.forbidden();
    }

    static String category(String c) {
        if (c == null || !CATEGORIES.contains(c)) throw new Problem(400, "invalid");
        return c;
    }
}
