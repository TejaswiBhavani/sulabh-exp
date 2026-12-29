package com.sulabh;

/** An error the screens can explain. The code is translated there. */
public class Problem extends RuntimeException {
    final int status;

    public Problem(int status, String code) {
        super(code);
        this.status = status;
    }

    static Problem notFound() { return new Problem(404, "notFound"); }
    static Problem forbidden() { return new Problem(403, "forbidden"); }
}
