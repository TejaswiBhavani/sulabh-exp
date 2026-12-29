package com.sulabh;

import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** Counts attempts in memory, so nobody can guess passwords or flood the app. */
@Component
class Limits {
    private record Count(long until, int n) {}

    private final ConcurrentHashMap<String, Count> counts = new ConcurrentHashMap<>();

    void hit(String key, int max, int minutes) {
        long now = System.currentTimeMillis();
        if (counts.size() > 10_000) counts.values().removeIf(c -> c.until < now);
        Count c = counts.compute(key, (k, old) -> old == null || old.until < now ? new Count(now + minutes * 60_000L, 1) : new Count(old.until, old.n + 1));
        if (c.n > max) throw new Problem(429, "tooMany");
    }

    void clear(String key) { counts.remove(key); }
}
