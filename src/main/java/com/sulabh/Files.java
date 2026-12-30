package com.sulabh;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.multipart.MultipartFile;

/** Keeps uploaded files in the database. */
final class Files {
    private Files() {}

    static void add(JdbcClient db, Long complaint, Long event, Long campaign, boolean staff, MultipartFile file, boolean imagesOnly) throws IOException {
        byte[] data = file.getBytes();
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().replaceAll(".*[/\\\\]", "").replaceAll("[\\p{Cntrl}\"<>]", "").strip();
        if (name.isEmpty()) name = "file";
        if (name.length() > 120) name = name.substring(name.length() - 120);
        String type = type(data, name.toLowerCase(Locale.ROOT));
        if (type == null || imagesOnly && !type.startsWith("image/")) throw new Problem(400, "fileType");
        db.sql("insert into files (complaint_id, event_id, campaign_id, by_staff, name, type, data) values (?,?,?,?,?,?,?)").params(Arrays.asList(complaint, event, campaign, staff, name, type, data)).update();
    }

    /** Looks at the file itself, because its name and type can say anything. */
    private static String type(byte[] d, String name) {
        String start = new String(d, 0, Math.min(d.length, 12), StandardCharsets.ISO_8859_1);
        if (start.startsWith("\u00ff\u00d8\u00ff")) return "image/jpeg";
        if (start.startsWith("\u0089PNG")) return "image/png";
        if (start.startsWith("RIFF") && start.endsWith("WEBP")) return "image/webp";
        if (start.startsWith("%PDF")) return "application/pdf";
        if (start.startsWith("ftyp", 4)) return "video/mp4";
        if (start.startsWith("\u001aE\u00df\u00a3")) return "video/webm";
        if (start.startsWith("\u00d0\u00cf\u0011\u00e0") && name.endsWith(".doc")) return "application/msword";
        if (start.startsWith("PK\u0003\u0004") && name.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        return null;
    }

    static ResponseEntity<byte[]> get(JdbcClient db, String owner, long ownerId, long id) {
        return db.sql("select name, type, data from files where id = ? and " + owner + " = ?").params(id, ownerId).query((rs, n) -> {
            String type = rs.getString(2);
            var how = type.startsWith("image/") || type.startsWith("video/") ? ContentDisposition.inline() : ContentDisposition.attachment();
            return ResponseEntity.ok().contentType(MediaType.parseMediaType(type)).header(HttpHeaders.CONTENT_DISPOSITION, how.filename(rs.getString(1), StandardCharsets.UTF_8).build().toString())
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=86400").body(rs.getBytes(3));
        }).optional().orElseThrow(Problem::notFound);
    }
}
