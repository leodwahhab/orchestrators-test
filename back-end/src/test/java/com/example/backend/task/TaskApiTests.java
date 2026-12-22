package com.example.backend.task;

import static org.assertj.core.api.Assertions.assertThat;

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
		send(HttpMethod.PUT, "/api/tasks/" + first, "{\"title\":\"First, edited\",\"done\":true}")
				.expectStatus().isOk();

		expectTasks("""
				[{"id":%d,"title":"First, edited","done":true},
				 {"id":%d,"title":"Second","done":false}]
				""".formatted(first, second));
	}

	@Test
	void updateChangesTitleAndDoneBothWays() {
		long id = create("Buy milk");

		send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\" Buy oat milk \",\"done\":true,\"extra\":1}")
				.expectStatus().isOk()
				.expectBody().json("""
						{"id":%d,"title":"Buy oat milk","done":true}
						""".formatted(id), JsonCompareMode.STRICT);
		send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"Buy oat milk\",\"done\":false}")
				.expectStatus().isOk();

		expectTasks("[{\"id\":%d,\"title\":\"Buy oat milk\",\"done\":false}]".formatted(id));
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
	@ValueSource(strings = { "{\"done\":true}", "{\"title\":null,\"done\":true}", "{\"title\":\"\",\"done\":true}",
			"{\"title\":\"   \",\"done\":true}" })
	void updateRequiresATitle(String body) {
		long id = create("Unchanged");

		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + id, body), HttpStatus.BAD_REQUEST, "Title is required");

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"title\":\"Changed\"}", "{\"title\":\"Changed\",\"done\":null}" })
	void updateRequiresDone(String body) {
		long id = create("Unchanged");

		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + id, body), HttpStatus.BAD_REQUEST, "Done is required");

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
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
		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"" + escaped + "\",\"done\":true}"),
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
		send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"" + title + "\",\"done\":true}")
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
		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"" + title + "\",\"done\":true}"),
				HttpStatus.BAD_REQUEST, detail);

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@ParameterizedTest
	@ValueSource(strings = { "{\"title\":", "not json", "" })
	void unreadableBodyIsABadRequest(String body) {
		long id = create("Unchanged");

		expectBadRequest(send(HttpMethod.POST, "/api/tasks", body));
		expectBadRequest(send(HttpMethod.PUT, "/api/tasks/" + id, body));

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@Test
	void doneThatIsNotABooleanIsABadRequest() {
		long id = create("Unchanged");

		expectBadRequest(send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"x\",\"done\":\"maybe\"}"));

		expectTasks("[{\"id\":%d,\"title\":\"Unchanged\",\"done\":false}]".formatted(id));
	}

	@Test
	void nonNumericIdIsABadRequest() {
		expectBadRequest(send(HttpMethod.PUT, "/api/tasks/abc", "{\"title\":\"x\",\"done\":true}"));
		expectBadRequest(client.delete().uri("/api/tasks/abc").exchange());
	}

	@Test
	void unknownIdIsNotFound() {
		long deleted = create("Gone");
		client.delete().uri("/api/tasks/" + deleted).exchange().expectStatus().isNoContent();

		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + deleted, "{\"title\":\"x\",\"done\":true}"),
				HttpStatus.NOT_FOUND, "Task not found");
		expectProblem(client.delete().uri("/api/tasks/" + deleted).exchange(), HttpStatus.NOT_FOUND,
				"Task not found");

		expectTasks("[]");
	}

	// U+1F600 is one character that Java and the database store as two units
	@Test
	void anEmojiCountsAsOneCharacterTowardsTheLimit() {
		String title = "\ud83d\ude00".repeat(200);

		long id = create(title);
		send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"" + title + "\",\"done\":true}")
				.expectStatus().isOk();
		expectTasks("[{\"id\":%d,\"title\":\"%s\",\"done\":true}]".formatted(id, title));

		String tooLong = title + "\ud83d\ude00";
		String detail = "Title must be at most 200 characters";
		expectProblem(send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + tooLong + "\"}"),
				HttpStatus.BAD_REQUEST, detail);
		expectProblem(send(HttpMethod.PUT, "/api/tasks/" + id, "{\"title\":\"" + tooLong + "\",\"done\":true}"),
				HttpStatus.BAD_REQUEST, detail);
	}

	private long create(String title) {
		send(HttpMethod.POST, "/api/tasks", "{\"title\":\"" + title + "\"}").expectStatus().isCreated();
		return jdbc.queryForObject("select max(id) from task", Long.class);
	}

	private RestTestClient.ResponseSpec send(HttpMethod method, String uri, String json) {
		return client.method(method).uri(uri).contentType(MediaType.APPLICATION_JSON).body(json).exchange();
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
