package com.example.backend.task;

/** Body of POST and PATCH. A null field was either omitted or sent as null. */
record TaskRequest(String title, Boolean completed) {
}
