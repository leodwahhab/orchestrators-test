package com.example.backend.task;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

class TaskTitleTests {

	@ParameterizedTest
	@NullSource
	@ValueSource(strings = { "", "   ", "\t\r\n", "\u00A0\u2003\u3000\uFEFF\u2028" })
	void rejectsMissingOrBlank(String raw) {
		assertThatExceptionOfType(InvalidTaskException.class).isThrownBy(() -> TaskTitle.normalize(raw))
			.withMessage("Title is required.");
	}

	@ParameterizedTest
	@ValueSource(strings = { "a", "😀" })
	void acceptsFrom1To120CodePoints(String character) {
		assertThat(TaskTitle.normalize(character)).isEqualTo(character);
		assertThat(TaskTitle.normalize(character.repeat(120))).isEqualTo(character.repeat(120));
	}

	@ParameterizedTest
	@ValueSource(strings = { "a", "😀" })
	void rejects121CodePoints(String character) {
		assertThatExceptionOfType(InvalidTaskException.class)
			.isThrownBy(() -> TaskTitle.normalize(character.repeat(121)))
			.withMessage("Title must be at most 120 characters.");
	}

	@Test
	void measuresLengthAfterTrimming() {
		assertThat(TaskTitle.normalize(" " + "a".repeat(120) + " ")).hasSize(120);
	}

	@Test
	void trimsLikeJavaScriptAndKeepsInnerSpaces() {
		assertThat(TaskTitle.normalize("\uFEFF\u00A0\t Buy  \u00A0 milk\n\u00A0")).isEqualTo("Buy  \u00A0 milk");
	}

	@Test
	void keepsControlCharactersThatJavaScriptKeeps() {
		assertThat(TaskTitle.normalize("\u001Fa\u200B")).isEqualTo("\u001Fa\u200B");
	}

}
