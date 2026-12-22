package com.example.backend.task;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.client.RestTestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TaskApiTests {

	@LocalServerPort
	private int port;

	@Autowired
	private JdbcTemplate jdbc;

	private RestTestClient client;

	@BeforeEach
	void setUp() {
		jdbc.update("delete from task");
		client = RestTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();
	}

	@Test
	void listIsAnEmptyArrayWhenThereAreNoTasks() {
		expectTasks("[]");
	}

	@Test
	void createReturnsTheNewTaskNotDoneWithATrimmedTitle() {
		send(HttpMethod.POST, "/api/tasks", "{\"title\":\"  Buy milk  \"}")
				.expectStatus().isCreated()
				.expectBody()
				.jsonPath("$.id").isNumber()
				.jsonPath("$.title").isEqualTo("Buy milk")
				.jsonPath("$.done").isEqualTo(false);

		client.get().uri("/api/tasks").exchange()
				.expectBody().jsonPath("$[0].title").isEqualTo("Buy milk");
	}

	@Test
	void createIgnoresUnknownFieldsAndClientChosenIdAndDone() {
		long existing = create("First");

		send(HttpMethod.POST, "/api/tasks",
				"{\"id\":" + existing + ",\"title\":\"Second\",\"done\":true,\"color\":\"red\"}")
				.expectStatus().isCreated()
				.expectBody()
				.jsonPath("$.done").isEqualTo(false)
				.jsonPath("$.id").value(Long.class, id -> assertThat(id).isNotEqualTo(existing));
	}

	@Test
	void listIsOldestFirstAlsoAfterAnUpdate() {
		long first = create("First");
		long second = create("Second");
		send(HttpMethod.PATCH, "/api/tasks/" + first, "{\"title\":\"First, edited\",\"done\":true}")
				.expectStatus().isOk();

		expectTasks("""
				[{"id":%d,"title":"First, edited","done":true},
				 {"id":%d,"title":"Second","done":false}]
				""".formatted(first, second));
	}

	@Test
	void changingOnlyTheTitleKeepsDone() {
		long id = create("Buy milk");
		change(id, "{\"done\":true}").expectStatus().isOk();

		change(id, "{\"title\":\" Buy oat milk \",\"extra\":1}")
				.expectStatus().isOk()
				.expectBody().json(task(id, "Buy oat milk", true), JsonCompareMode.STRICT);

		expectTasks("[" + task(id, "Buy oat milk", true) + "]");
	}

	@Test
	void changingOnlyDoneKeepsTheTitle() {
		long id = create("Buy milk");

		change(id, "{\"done\":true}")
				.expectStatus().isOk()
				.expectBody().json(task(id, "Buy milk", true), JsonCompareMode.STRICT);
		change(id, "{\"done\":false,\"title\":null}")
				.expectStatus().isOk()
				.expectBody().json(task(id, "Buy milk", false), JsonCompareMode.STRICT);

		expectTasks("[" + task(id, "Buy milk", false) + "]");
	}

	@Test
	void bothFieldsCanBeChangedAtOnce() {
		long id = create("Buy milk");
		long other = create("Other");

		change(id, "{\"title\":\"Buy oat milk\",\"done\":true}")
				.expectStatus().isOk()
				.expectBody().json(task(id, "Buy oat milk", true), JsonCompareMode.STRICT);

		expectTasks("[" + task(id, "Buy oat milk", true) + "," + task(other, "Other", false) + "]");
	}

	@Test
	void renameThenTickKeepsBoth() {
		long id = create("alpha");

		change(id, "{\"title\":\"alpha renamed\"}").expectStatus().isOk();
		change(id, "{\"done\":true}")
				.expectBody().json(task(id, "alpha renamed", true), JsonCompareMode.STRICT);
	}

	@Test
	void tickThenRenameKeepsBoth() {
		long id = create("alpha");

		change(id, "{\"done\":true}").expectStatus().isOk();
		change(id, "{\"title\":\"alpha renamed\"}")
				.expectBody().json(task(id, "alpha renamed", true), JsonCompareMode.STRICT);
	}

	@Test
	void simultaneousRenameAndTickDoNotUndoEachOther() {
		for (int round = 0; round < 25; round++) {
			long id = create("before");

			CompletableFuture.allOf(
					CompletableFuture.runAsync(() -> change(id, "{\"title\":\"after\"}").expectStatus().isOk()),
					CompletableFuture.runAsync(() -> change(id, "{\"done\":true}").expectStatus().isOk()))
					.join();

			assertThat(jdbc.queryForObject("select title from task where id = ? and done", String.class, id))
					.isEqualTo("after");
		}
	}

	@ParameterizedTest
	@ValueSource(strings = { "{}", "{\"title\":null}", "{\"done\":null}", "{\"title\":null,\"done\":null}",
			"{\"color\":\"red\"}" })
	void changeWithoutTitleOrDoneIsRejected(String body) {
		long id = create("Unchanged");

		expectProblem(change(id, body), HttpStatus.BAD_REQUEST, "Title or done is required");

		expectTasks("[" + task(id, "Unchanged", false) + "]");
	}

	@Test
	void putIsNoLongerAllowed() {
		long id = create("Unchanged");

		send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"x\",\"done\":true}")
				.expectStatus().isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);

		expectTasks("[" + task(id, "Unchanged", false) + "]");
	}

	@Test
	void deleteRemovesOnlyThatTask() {
		long removed = create("Remove me");
		long kept = create("Keep me");

		client.delete().uri("/api/tasks/" + removed).exchange()
				.expectStatus().isNoContent()
				.expectBody().isEmpty();

		expectTasks("[{\"id\":%d,\"title\":\"Keep me\",\"done\":false}]".formatted(kept));
	}

	@ParameterizedTest
	@ValueSource(strings = { "{}", "{\"title\":null}", "{\"title\":\"\"}", "{\"title\":\"   \"}",
			"{\"title\":\" \\t\\n \"}" })
	void createRequiresATitle(String body) {
		expectProblem(send(HttpMethod.POST, "/api/tasks", body), HttpStatus.BAD_REQUEST, "Title is required");

		expectTasks("[]");
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"title\":\"\"}", "{\"title\":\"   \",\"done\":true}" })
	void changeToABlankTitleChangesNothing(String body) {
		long id = create("Unchanged");

		expectProblem(change(id, body), HttpStatus.BAD_REQUEST, "Title is required");

		expectTasks("[" + task(id, "Unchanged", false) + "]");
	}

	// no-break spaces, zero-width characters, soft hyphen, fillers, blank Braille, variation selector
	@ParameterizedTest
	@ValueSource(strings = { "\u00a0\u00a0", "\u2007\u202f", "\u200b", "\u200c\u200d\u2060\ufeff", "\u00ad",
			" \u200b \u00a0 ", "\u3164", "\u2800", "\ufe0f", "\u0001" })
	void titleThatLooksBlankIsRejected(String title) {
		long id = create("Unchanged");
		// JSON unicode escapes, so that control characters arrive as valid JSON
		String escaped = title.chars().mapToObj("\\u%04x"::formatted).collect(Collectors.joining());

		expectProblem(send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + escaped + "\"}"),
				HttpStatus.BAD_REQUEST, "Title is required");
		expectProblem(change(id, "{\"title\":\"" + escaped + "\",\"done\":true}"),
				HttpStatus.BAD_REQUEST, "Title is required");

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	// a family emoji joined by U+200D, a red heart with a variation selector, a word with a zero-width space
	@ParameterizedTest
	@ValueSource(strings = { "\ud83d\udc68\u200d\ud83d\udc69\u200d\ud83d\udc67", "\u2764\ufe0f", "a\u200bb", "." })
	void titleWithSomethingVisibleIsKeptAsTyped(String title) {
		send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + title + "\"}")
				.expectStatus().isCreated()
				.expectBody().jsonPath("$.title").isEqualTo(title);
	}

	@Test
	void titleOfExactly200CharactersIsAccepted() {
		String title = "a".repeat(200);

		long id = create("  " + title + "  ");
		send(HttpMethod.PATCH, "/api/tasks/" + id, "{\"title\":\"" + title + "\",\"done\":true}")
				.expectStatus().isOk()
				.expectBody().jsonPath("$.title").isEqualTo(title);

		expectTasks("[{\"id\":%d,\"title\":\"%s\",\"done\":true}]".formatted(id, title));
	}

	@Test
	void titleOf201CharactersIsRejected() {
		long id = create("Unchanged");
		String title = "a".repeat(201);
		String detail = "Title must be at most 200 characters";

		expectProblem(send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + title + "\"}"),
				HttpStatus.BAD_REQUEST, detail);
		expectProblem(send(HttpMethod.PATCH, "/api/tasks/" + id, "{\"title\":\"" + title + "\",\"done\":true}"),
				HttpStatus.BAD_REQUEST, detail);

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"title\":", "not json", "" })
	void unreadableBodyIsABadRequest(String body) {
		long id = create("Unchanged");

		expectBadRequest(send(HttpMethod.POST, "/api/tasks", body));
		expectBadRequest(send(HttpMethod.PATCH, "/api/tasks/" + id, body));

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@Test
	void doneThatIsNotABooleanIsABadRequest() {
		long id = create("Unchanged");

		expectBadRequest(send(HttpMethod.PATCH, "/api/tasks/" + id, "{\"title\":\"x\",\"done\":\"maybe\"}"));

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@Test
	void nonNumericIdIsABadRequest() {
		expectBadRequest(send(HttpMethod.PATCH, "/api/tasks/abc", "{\"title\":\"x\",\"done\":true}"));
		expectBadRequest(client.delete().uri("/api/tasks/abc").exchange());
	}

	@Test
	void unknownIdIsNotFound() {
		long deleted = create("Gone");
		client.delete().uri("/api/tasks/" + deleted).exchange().expectStatus().isNoContent();

		expectProblem(change(deleted, "{\"title\":\"x\"}"), HttpStatus.NOT_FOUND, "Task not found");
		expectProblem(change(deleted, "{\"done\":true}"), HttpStatus.NOT_FOUND, "Task not found");
		expectProblem(client.delete().uri("/api/tasks/" + deleted).exchange(), HttpStatus.NOT_FOUND,
				"Task not found");

		expectTasks("[]");
	}

	// U+1F600 is one character that Java and the database store as two units
	@Test
	void anEmojiCountsAsOneCharacterTowardsTheLimit() {
		String title = "\ud83d\ude00".repeat(200);

		long id = create(title);
		change(id, "{\"title\":\"" + title + "\",\"done\":true}")
				.expectStatus().isOk();
		expectTasks("[{\"id\":%d,\"title\":\"%s\",\"done\":true}]".formatted(id, title));

		String tooLong = title + "\ud83d\ude00";
		String detail = "Title must be at most 200 characters";
		expectProblem(send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + tooLong + "\"}"),
				HttpStatus.BAD_REQUEST, detail);
		expectProblem(change(id, "{\"title\":\"" + tooLong + "\",\"done\":true}"),
				HttpStatus.BAD_REQUEST, detail);
	}

	private long create(String title) {
		send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + title + "\"}").expectStatus().isCreated();
		return jdbc.queryForObject("select max(id) from task", Long.class);
	}

	private RestTestClient.ResponseSpec send(HttpMethod method, String uri, String json) {
		return client.method(method).uri(uri).contentType(MediaType.APPLICATION_JSON).body(json).exchange();
	}

	private RestTestClient.ResponseSpec change(long id, String json) {
		return send(HttpMethod.PATCH, "/api/tasks/" + id, json);
	}

	private static String task(long id, String title, boolean done) {
		return "{\"id\":%d,\"title\":\"%s\",\"done\":%b}".formatted(id, title, done);
	}

	private void expectTasks(String json) {
		client.get().uri("/api/tasks").exchange()
				.expectStatus().isOk()
				.expectBody().json(json, JsonCompareMode.STRICT);
	}

	private static RestTestClient.BodyContentSpec expectBadRequest(RestTestClient.ResponseSpec response) {
		return response.expectStatus().isBadRequest()
				.expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody()
				.jsonPath("$.status").isEqualTo(400)
				.jsonPath("$.title").isEqualTo("Bad Request");
	}

	private static void expectProblem(RestTestClient.ResponseSpec response, HttpStatus status, String detail) {
		response.expectStatus().isEqualTo(status)
				.expectHeader().contentType(MediaType.APPLICATION_PROBLEM_JSON)
				.expectBody()
				.jsonPath("$.status").isEqualTo(status.value())
				.jsonPath("$.title").isEqualTo(status.getReasonPhrase())
				.jsonPath("$.detail").isEqualTo(detail);
	}

}
