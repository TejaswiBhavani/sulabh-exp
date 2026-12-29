package com.sulabh;

import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
class Errors {
    private static ResponseEntity<?> answer(int status, String code) {
        return ResponseEntity.status(status).body(Map.of("error", code));
    }

    @ExceptionHandler
    ResponseEntity<?> problem(Problem e) { return answer(e.status, e.getMessage()); }

    @ExceptionHandler
    ResponseEntity<?> invalid(MethodArgumentNotValidException e) {
        var field = e.getBindingResult().getFieldError();
        return ResponseEntity.badRequest().body(Map.of("error", "invalid", "field", field == null ? "" : field.getField()));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<?> unreadable(Exception e) { return answer(400, "invalid"); }

    @ExceptionHandler
    ResponseEntity<?> tooBig(MaxUploadSizeExceededException e) { return answer(413, "photoSize"); }

    @ExceptionHandler
    ResponseEntity<?> other(Exception e) {
        if (e instanceof ErrorResponse r) return answer(r.getStatusCode().value(), r.getStatusCode().value() == 404 ? "notFound" : "invalid");
        LoggerFactory.getLogger(Errors.class).error("Unexpected error", e);
        return answer(500, "server");
    }
}
