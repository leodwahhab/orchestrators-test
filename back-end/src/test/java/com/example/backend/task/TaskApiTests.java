package com.example.backend.task;

import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.ResultMatcher;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.emptyString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Covers the REST contract in section 4 of docs/system-design.md. */
@SpringBootTest
@AutoConfigureMockMvc
class TaskApiTests {

	private static final String TITLE_NOT_TEXT = "Title is required and must be text.";

	private static final String TITLE_EMPTY = "Title must not be empty.";

	private static final String TITLE_TOO_LONG = "Title must have at most 120 characters.";

	private static final String COMPLETED_NOT_BOOLEAN = "Completed must be true or false.";

	private static final String NOTHING_TO_UPDATE = "Provide title or completed.";

	private static final String EMOJI = "\uD83D\uDE00";

	private static final long UNKNOWN_ID = 999_999;

	@Autowired
	private MockMvc mvc;

	@Autowired
	private JdbcClient jdbc;

	@Autowired
	private TaskRepository tasks;

	@BeforeEach
	void clearTasks() {
		jdbc.sql("DELETE FROM task").update();
	}

	// GET

	@Test
	void listIsEmptyArrayWithoutTasks() throws Exception {
		mvc.perform(get("/api/tasks")).andExpect(status().isOk()).andExpect(json("[]"));
	}

	@Test
	void listReturnsNewestFirstAndChangingATaskDoesNotMoveIt() throws Exception {
		Task first = tasks.create("First");
		Task second = tasks.create("Second");

		send(patch("/api/tasks/{id}", first.id()), "{\"title\": \"Edited\", \"completed\": true}")
			.andExpect(status().isOk());

		mvc.perform(get("/api/tasks"))
			.andExpect(status().isOk())
			.andExpect(content().contentType(MediaType.APPLICATION_JSON))
			.andExpect(json("""
					[{"id": %d, "title": "Second", "completed": false},
					 {"id": %d, "title": "Edited", "completed": true}]
					""".formatted(second.id(), first.id())));
	}

	@Test
	void getReturnsTheTask() throws Exception {
		Task task = tasks.create("Buy milk");

		mvc.perform(get("/api/tasks/{id}", task.id()))
			.andExpect(status().isOk())
			.andExpect(json("{\"id\": %d, \"title\": \"Buy milk\", \"completed\": false}".formatted(task.id())));
	}

	// POST

	@Test
	void createTrimsStoresAndReturnsTheTask() throws Exception {
		send(post("/api/tasks"), "{\"title\": \"  Buy  milk\\n\"}").andExpect(status().isCreated());

		Task saved = tasks.findAll().getFirst();
		assertThat(saved.title()).isEqualTo("Buy  milk");
		assertThat(saved.completed()).isFalse();
	}

	@Test
	void createReturnsLocationAndIgnoresIdCompletedAndUnknownFields() throws Exception {
		ResultActions result = send(post("/api/tasks"),
				"{\"title\": \"Buy milk\", \"completed\": true, \"id\": 999999, \"color\": \"red\"}");

		Task saved = tasks.findAll().getFirst();
		assertThat(saved.id()).isNotEqualTo(UNKNOWN_ID);
		result.andExpect(status().isCreated())
			.andExpect(header().string("Location", "/api/tasks/" + saved.id()))
			.andExpect(json("{\"id\": %d, \"title\": \"Buy milk\", \"completed\": false}".formatted(saved.id())));
	}

	@Test
	void createAllowsDuplicateTitlesAsIndependentTasks() throws Exception {
		send(post("/api/tasks"), titleBody("Buy milk")).andExpect(status().isCreated());
		send(post("/api/tasks"), titleBody("Buy milk")).andExpect(status().isCreated());

		assertThat(tasks.findAll()).hasSize(2).extracting(Task::id).doesNotHaveDuplicates();
	}

	static Stream<String> validTitles() {
		return Stream.of("a", "a".repeat(120), EMOJI.repeat(120), "<b>hi</b> 'é' \"ção\" " + EMOJI);
	}

	@ParameterizedTest
	@MethodSource("validTitles")
	void validTitlesAreStoredExactlyAsSent(String title) throws Exception {
		send(post("/api/tasks"), titleBody(title)).andExpect(status().isCreated())
			.andExpect(jsonPath("$.title").value(title));

		Task saved = tasks.findAll().getFirst();
		assertThat(saved.title()).isEqualTo(title);
		send(patch("/api/tasks/{id}", saved.id()), titleBody(title)).andExpect(status().isOk())
			.andExpect(jsonPath("$.title").value(title));
	}

	@Test
	void lengthIsCheckedAfterTrimming() throws Exception {
		send(post("/api/tasks"), titleBody(" ".repeat(50) + "a".repeat(120) + "\u00A0".repeat(50)))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.title").value("a".repeat(120)));
	}

	static Stream<Arguments> invalidTitleBodies() {
		return Stream.of(Arguments.of("{\"title\": null}", TITLE_NOT_TEXT),
				Arguments.of("{\"title\": 123}", TITLE_NOT_TEXT), Arguments.of("{\"title\": true}", TITLE_NOT_TEXT),
				Arguments.of("{\"title\": [\"a\"]}", TITLE_NOT_TEXT),
				Arguments.of("{\"title\": \"\"}", TITLE_EMPTY), Arguments.of("{\"title\": \" \\t\\n \"}", TITLE_EMPTY),
				Arguments.of(titleBody("\u00A0"), TITLE_EMPTY),
				Arguments.of(titleBody("a".repeat(121)), TITLE_TOO_LONG),
				Arguments.of(titleBody(EMOJI.repeat(121)), TITLE_TOO_LONG),
				Arguments.of("{\"title\": \"\", \"completed\": null}", TITLE_EMPTY));
	}

	@ParameterizedTest
	@MethodSource("invalidTitleBodies")
	void createRejectsInvalidTitles(String body, String detail) throws Exception {
		send(post("/api/tasks"), body).andExpectAll(problem(400, "Bad Request", detail));

		assertThat(tasks.findAll()).isEmpty();
	}

	@Test
	void createRejectsMissingTitle() throws Exception {
		send(post("/api/tasks"), "{\"completed\": true}").andExpectAll(problem(400, "Bad Request", TITLE_NOT_TEXT));

		assertThat(tasks.findAll()).isEmpty();
	}

	// PATCH

	@Test
	void updateChangesOnlyTheFieldsSent() throws Exception {
		long id = tasks.create("Buy milk").id();

		send(patch("/api/tasks/{id}", id), "{\"completed\": true}").andExpect(status().isOk())
			.andExpect(json("{\"id\": %d, \"title\": \"Buy milk\", \"completed\": true}".formatted(id)));
		send(patch("/api/tasks/{id}", id), "{\"title\": \" Buy bread \"}").andExpect(status().isOk())
			.andExpect(json("{\"id\": %d, \"title\": \"Buy bread\", \"completed\": true}".formatted(id)));
		send(patch("/api/tasks/{id}", id), "{\"completed\": false}").andExpect(status().isOk())
			.andExpect(json("{\"id\": %d, \"title\": \"Buy bread\", \"completed\": false}".formatted(id)));

		assertThat(tasks.findById(id)).contains(new Task(id, "Buy bread", false));
	}

	@Test
	void updateChangesOnlyTheTargetTaskAndIgnoresIdAndUnknownFields() throws Exception {
		Task other = tasks.create("Other");
		long id = tasks.create("Buy milk").id();

		send(patch("/api/tasks/{id}", id),
				"{\"title\": \"Edited\", \"completed\": true, \"id\": %d, \"color\": \"red\"}".formatted(other.id()))
			.andExpect(status().isOk())
			.andExpect(json("{\"id\": %d, \"title\": \"Edited\", \"completed\": true}".formatted(id)));

		assertThat(tasks.findAll()).containsExactly(new Task(id, "Edited", true), other);
	}

	/** Two tabs: renaming in one must not undo completing in the other. */
	@Test
	void simultaneousUpdatesOfDifferentFieldsAreBothKept() throws Exception {
		CyclicBarrier start = new CyclicBarrier(2);
		try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
			for (int round = 0; round < 200; round++) {
				long id = tasks.create("Old").id();
				Future<?> rename = executor.submit(() -> {
					start.await(10, TimeUnit.SECONDS);
					return tasks.update(id, "New", null);
				});
				Future<?> complete = executor.submit(() -> {
					start.await(10, TimeUnit.SECONDS);
					return tasks.update(id, null, true);
				});
				rename.get();
				complete.get();

				assertThat(tasks.findById(id)).contains(new Task(id, "New", true));
			}
		}
	}

	static Stream<Arguments> invalidUpdateBodies() {
		return Stream.concat(invalidTitleBodies(),
				Stream.of(Arguments.of("{\"completed\": null}", COMPLETED_NOT_BOOLEAN),
						Arguments.of("{\"completed\": \"true\"}", COMPLETED_NOT_BOOLEAN),
						Arguments.of("{\"completed\": 1}", COMPLETED_NOT_BOOLEAN),
						Arguments.of("{\"title\": \"Edited\", \"completed\": \"true\"}", COMPLETED_NOT_BOOLEAN),
						Arguments.of("{\"title\": \"\", \"completed\": true}", TITLE_EMPTY),
						Arguments.of("{}", NOTHING_TO_UPDATE),
						Arguments.of("{\"id\": 1, \"color\": \"red\"}", NOTHING_TO_UPDATE)));
	}

	@ParameterizedTest
	@MethodSource("invalidUpdateBodies")
	void rejectedUpdateLeavesTheTaskUnchanged(String body, String detail) throws Exception {
		Task task = tasks.create("Buy milk");

		send(patch("/api/tasks/{id}", task.id()), body).andExpectAll(problem(400, "Bad Request", detail));

		assertThat(tasks.findAll()).containsExactly(task);
	}

	@Test
	void invalidBodyWinsOverUnknownTask() throws Exception {
		send(patch("/api/tasks/{id}", UNKNOWN_ID), "{\"title\": \"\"}")
			.andExpectAll(problem(400, "Bad Request", TITLE_EMPTY));
	}

	// DELETE

	@Test
	void deleteRemovesOnlyThatTaskAndRepeatingItIsNotFound() throws Exception {
		Task kept = tasks.create("Kept");
		long id = tasks.create("Deleted").id();

		mvc.perform(delete("/api/tasks/{id}", id)).andExpect(status().isNoContent()).andExpect(content().string(""));
		mvc.perform(delete("/api/tasks/{id}", id)).andExpectAll(problem(404, "Not Found", "Task not found."));

		assertThat(tasks.findAll()).containsExactly(kept);
	}

	// Errors shared by several endpoints

	@Test
	void unknownTaskIsNotFound() throws Exception {
		mvc.perform(get("/api/tasks/{id}", UNKNOWN_ID)).andExpectAll(problem(404, "Not Found", "Task not found."));
		send(patch("/api/tasks/{id}", UNKNOWN_ID), "{\"completed\": true}")
			.andExpectAll(problem(404, "Not Found", "Task not found."));
	}

	@ParameterizedTest
	@ValueSource(strings = { "abc", "1.5", "99999999999999999999" })
	void idMustBeAWholeNumber(String id) throws Exception {
		mvc.perform(get("/api/tasks/{id}", id)).andExpectAll(problem(400, "Bad Request"));
		send(patch("/api/tasks/{id}", id), "{\"completed\": true}").andExpectAll(problem(400, "Bad Request"));
		mvc.perform(delete("/api/tasks/{id}", id)).andExpectAll(problem(400, "Bad Request"));
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "{\"title\": ", "[]", "\"text\"", "null", "{\"title\": \"a\"} trailing" })
	void bodyMustBeAJsonObject(String body) throws Exception {
		Task task = tasks.create("Buy milk");

		send(post("/api/tasks"), body).andExpectAll(problem(400, "Bad Request"));
		send(patch("/api/tasks/{id}", task.id()), body).andExpectAll(problem(400, "Bad Request"));

		assertThat(tasks.findAll()).containsExactly(task);
	}

	@Test
	void contentTypeMustBeJson() throws Exception {
		Task task = tasks.create("Buy milk");

		mvc.perform(post("/api/tasks").contentType(MediaType.TEXT_PLAIN).content(titleBody("a")))
			.andExpectAll(problem(415, "Unsupported Media Type"));
		mvc.perform(patch("/api/tasks/{id}", task.id()).contentType(MediaType.TEXT_PLAIN).content(titleBody("a")))
			.andExpectAll(problem(415, "Unsupported Media Type"));

		assertThat(tasks.findAll()).containsExactly(task);
	}

	/** Another website could submit such a form without a CORS preflight. */
	@Test
	void htmlFormsAreRejected() throws Exception {
		Task task = tasks.create("Buy milk");

		mvc.perform(post("/api/tasks").contentType(MediaType.APPLICATION_FORM_URLENCODED).param("title", "a"))
			.andExpectAll(problem(415, "Unsupported Media Type"));
		mvc.perform(patch("/api/tasks/{id}", task.id()).contentType(MediaType.APPLICATION_FORM_URLENCODED)
			.param("title", "a")).andExpectAll(problem(415, "Unsupported Media Type"));

		assertThat(tasks.findAll()).containsExactly(task);
	}

	@Test
	void unacceptableResponseTypeIsRefusedBeforeSaving() throws Exception {
		Task task = tasks.create("Buy milk");

		send(post("/api/tasks").accept(MediaType.TEXT_HTML), titleBody("a"))
			.andExpectAll(problem(406, "Not Acceptable"));
		send(patch("/api/tasks/{id}", task.id()).accept(MediaType.TEXT_HTML), titleBody("a"))
			.andExpectAll(problem(406, "Not Acceptable"));

		assertThat(tasks.findAll()).containsExactly(task);
	}

	@Test
	void unknownPathAndMethodUseTheSharedErrorFormat() throws Exception {
		mvc.perform(get("/api/unknown")).andExpectAll(problem(404, "Not Found"));
		mvc.perform(request(HttpMethod.PUT, "/api/tasks")).andExpectAll(problem(405, "Method Not Allowed"));
	}

	private ResultActions send(MockHttpServletRequestBuilder request, String body) throws Exception {
		return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	/** Only for titles that need no JSON escaping other than quotes. */
	private static String titleBody(String title) {
		return "{\"title\": \"%s\"}".formatted(title.replace("\"", "\\\""));
	}

	/** Strict: a missing or extra field fails. */
	private static ResultMatcher json(String expected) {
		return content().json(expected, JsonCompareMode.STRICT);
	}

	private static ResultMatcher[] problem(int status, String title, String detail) {
		return Stream.concat(Stream.of(problem(status, title)), Stream.of(jsonPath("$.detail").value(detail)))
			.toArray(ResultMatcher[]::new);
	}

	private static ResultMatcher[] problem(int status, String title) {
		return new ResultMatcher[] { status().is(status), content().contentType(MediaType.APPLICATION_PROBLEM_JSON),
				jsonPath("$.status").value(status), jsonPath("$.title").value(title),
				jsonPath("$.detail").value(not(emptyString())) };
	}

}
