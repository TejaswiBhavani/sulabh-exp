package com.sulabh;

import java.util.Map;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Serves the screens. Every address without a dot is a page of the React app. */
@Controller
class Web {
    private final JdbcClient db;

    Web(JdbcClient db) { this.db = db; }

    @GetMapping("/api/health")
    @ResponseBody
    Map<String, String> health() {
        db.sql("select 1").query(Integer.class).single();
        return Map.of("status", "ok");
    }

    @GetMapping({"/", "/{page:[^.]*}", "/{page:[^.]*}/{id:[^.]*}", "/{page:[^.]*}/{id:[^.]*}/{more:[^.]*}"})
    String page(@PathVariable(required = false) String page) {
        if ("api".equals(page)) throw Problem.notFound();
        return "forward:/index.html";
    }

    @Configuration
    static class Files implements WebMvcConfigurer {
        @Override
        public void addResourceHandlers(ResourceHandlerRegistry r) {
            // These names change with their content, so browsers may keep them
            r.addResourceHandler("/assets/**").addResourceLocations("classpath:/static/assets/", "file:frontend/dist/assets/")
                .setCacheControl(CacheControl.maxAge(java.time.Duration.ofDays(365)).immutable());
            r.addResourceHandler("/**").addResourceLocations("classpath:/static/", "file:frontend/dist/").setCacheControl(CacheControl.noCache());
        }
    }
}
