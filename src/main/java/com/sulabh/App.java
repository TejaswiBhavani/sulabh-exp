package com.sulabh;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class App {
    public static void main(String[] args) {
        useDatabaseUrl(System.getenv("DATABASE_URL"));
        SpringApplication.run(App.class, args);
    }

    /** Accepts the address the way database hosts show it: postgresql://user:password@host/name?sslmode=require */
    static void useDatabaseUrl(String value) {
        if (value == null || value.isBlank()) return;
        String url = value.strip().replaceFirst("^psql\\s+", "").replaceAll("^['\"]|['\"]$", "");
        URI uri = URI.create(url);
        if (uri.getScheme() == null || !uri.getScheme().startsWith("postgres") || uri.getUserInfo() == null)
            throw new IllegalArgumentException("DATABASE_URL must look like postgresql://user:password@host/name");
        String[] login = uri.getRawUserInfo().split(":", 2);
        String ssl = url.contains("sslmode=require") ? "&sslmode=require" : "";
        // No server-side prepared statements, so it also works behind a connection pooler
        System.setProperty("spring.datasource.url", "jdbc:postgresql://" + uri.getHost() + ":" + (uri.getPort() < 0 ? 5432 : uri.getPort())
            + uri.getPath() + "?prepareThreshold=0" + ssl);
        System.setProperty("spring.datasource.username", decode(login[0]));
        System.setProperty("spring.datasource.password", login.length > 1 ? decode(login[1]) : "");
    }

    private static String decode(String s) {
        return URLDecoder.decode(s.replace("+", "%2B"), StandardCharsets.UTF_8);
    }
}
