package com.example.backend.task;

final class TaskTitle {

	static final int MAX_CODE_POINTS = 120;

	private TaskTitle() {
	}

	static String normalize(String raw) {
		String title = raw == null ? "" : trim(raw);
		if (title.isEmpty()) {
			throw new InvalidTaskException("Title is required.");
		}
		if (title.codePointCount(0, title.length()) > MAX_CODE_POINTS) {
			throw new InvalidTaskException("Title must be at most " + MAX_CODE_POINTS + " characters.");
		}
		return title;
	}

	private static String trim(String value) {
		int start = 0;
		int end = value.length();
		while (start < end && isJavaScriptWhitespace(value.charAt(start))) {
			start++;
		}
		while (end > start && isJavaScriptWhitespace(value.charAt(end - 1))) {
			end--;
		}
		return value.substring(start, end);
	}

	// Same set as JavaScript's trim(), so both sides agree on what is blank; strip() keeps
	// non-breaking spaces and the byte order mark.
	private static boolean isJavaScriptWhitespace(char c) {
		return Character.isSpaceChar(c) || (c >= 9 && c <= 13) || c == 0xFEFF;
	}

}
