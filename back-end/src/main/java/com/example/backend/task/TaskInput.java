package com.example.backend.task;

import java.util.Map;
import java.util.regex.Pattern;

/**
 * Validated values from a request body. A null component means the field was not sent.
 */
record TaskInput(String title, Boolean completed) {

	private static final int MAX_TITLE_LENGTH = 120;

	/**
	 * Leading or trailing characters that JavaScript's trim() removes, so both sides agree.
	 * The lookbehind and possessive quantifiers keep matching linear on long whitespace runs.
	 */
	private static final Pattern OUTER_WHITESPACE = Pattern
		.compile("\\A[\\s\\p{Z}\\uFEFF]++|(?<![\\s\\p{Z}\\uFEFF])[\\s\\p{Z}\\uFEFF]++\\z");

	static TaskInput forCreate(Map<String, Object> body) {
		return new TaskInput(validTitle(body.get("title")), null);
	}

	static TaskInput forUpdate(Map<String, Object> body) {
		boolean hasTitle = body.containsKey("title");
		boolean hasCompleted = body.containsKey("completed");
		if (!hasTitle && !hasCompleted) {
			throw new InvalidTaskException("Provide title or completed.");
		}
		String title = hasTitle ? validTitle(body.get("title")) : null;
		Boolean completed = hasCompleted ? validCompleted(body.get("completed")) : null;
		return new TaskInput(title, completed);
	}

	private static String validTitle(Object value) {
		if (!(value instanceof String raw)) {
			throw new InvalidTaskException("Title is required and must be text.");
		}
		String title = OUTER_WHITESPACE.matcher(raw).replaceAll("");
		if (title.isEmpty()) {
			throw new InvalidTaskException("Title must not be empty.");
		}
		if (title.codePointCount(0, title.length()) > MAX_TITLE_LENGTH) {
			throw new InvalidTaskException("Title must have at most 120 characters.");
		}
		return title;
	}

	private static Boolean validCompleted(Object value) {
		if (!(value instanceof Boolean completed)) {
			throw new InvalidTaskException("Completed must be true or false.");
		}
		return completed;
	}

}
