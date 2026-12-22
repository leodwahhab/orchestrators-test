package com.example.backend.task;

import java.time.Duration;
import java.util.Map;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

class TaskInputTests {

	/** Everything JavaScript's trim() removes: ECMAScript WhiteSpace and LineTerminator. */
	private static final String JS_WHITESPACE = "\t\n\u000B\f\r \u00A0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006"
			+ "\u2007\u2008\u2009\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF";

	@Test
	void trimsTheSameCharactersAsJavaScript() {
		StringBuilder trimmed = new StringBuilder();
		for (char c = 0; c < Character.MAX_VALUE; c++) {
			if (trim(c + "a" + c).equals("a")) {
				trimmed.append(c);
			}
		}

		assertThat(trimmed.toString()).isEqualTo(JS_WHITESPACE);
	}

	@Test
	void trimsWholeRunsAndKeepsInteriorWhitespace() {
		assertThat(trim(JS_WHITESPACE + "a" + JS_WHITESPACE + "b" + JS_WHITESPACE)).isEqualTo("a" + JS_WHITESPACE + "b");
	}

	/** A naive regex takes quadratic time here. */
	@Test
	void rejectsALongInteriorRunQuickly() {
		String title = "a" + " ".repeat(1_000_000) + "b";

		assertTimeoutPreemptively(Duration.ofSeconds(5),
				() -> assertThatExceptionOfType(InvalidTaskException.class)
					.isThrownBy(() -> trim(title)));
	}

	private static String trim(String title) {
		return TaskInput.forCreate(Map.of("title", title)).title();
	}

}
