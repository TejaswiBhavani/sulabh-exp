package com.sulabh;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;

final class Db {
    private Db() {}

    /** Runs an insert and returns the new id. */
    static long insert(JdbcClient.StatementSpec statement) {
        var key = new GeneratedKeyHolder();
        statement.update(key, "id");
        return key.getKey().longValue();
    }
}
