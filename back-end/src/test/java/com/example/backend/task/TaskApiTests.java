package com.example.backend.task;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.ResultMatcher;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TaskApiTests {

	private static final String UNREADABLE = "Failed to read request";

	@Autowired
	private MockMvc mvc;

	@Autowired
	private TaskRepository tasks;

	@Autowired
	private JdbcClient jdbc;

	@BeforeEach
	void clearTasks() {
		jdbc.sql("DELETE FROM task").update();
	}

	@Test
	void listsNoTasks() throws Exception {
		mvc.perform(get("/api/tasks")).andExpect(status().isOk()).andExpect(content().json("[]"));
	}

	@Test
	void listsNewestFirstEvenAfterAnUpdate() throws Exception {
		Task first = tasks.create("first");
		Task second = tasks.create("second");
		patch(first.id(), "{\"completed\": true}").andExpect(status().isOk());

		mvc.perform(get("/api/tasks"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(2))
			.andExpect(jsonPath("$[0].id").value(second.id()))
			.andExpect(jsonPath("$[1].id").value(first.id()));
	}

	@Test
	void getsATask() throws Exception {
		Task task = tasks.create("Buy milk");

		mvc.perform(get("/api/tasks/{id}", task.id())).andExpect(status().isOk()).andExpect(isTask(task));
	}

	@Test
	void createsATaskWithATrimmedTitle() throws Exception {
		post("{\"title\": \"  Buy  milk \"}").andExpect(status().isCreated())
			.andExpect(isTask(new Task(onlyTask().id(), "Buy  milk", false)));
		assertThat(onlyTask().title()).isEqualTo("Buy  milk");
	}

	@Test
	void ignoresCompletedAndUnknownFieldsOnCreate() throws Exception {
		post("{\"id\": 999999, \"title\": \"a\", \"completed\": true, \"other\": 1}").andExpect(status().isCreated())
			.andExpect(isTask(new Task(onlyTask().id(), "a", false)));
		assertThat(onlyTask().id()).isNotEqualTo(999999);
	}

	@ParameterizedTest
	@ValueSource(strings = { "a", "😀" })
	void storesTitlesOf120CodePointsAndRejects121(String character) throws Exception {
		post("{\"title\": \"" + character.repeat(120) + "\"}").andExpect(status().isCreated());
		assertThat(onlyTask().title()).isEqualTo(character.repeat(120));

		post("{\"title\": \"" + character.repeat(121) + "\"}")
			.andExpect(problem(HttpStatus.BAD_REQUEST, "Title must be at most 120 characters."));
		assertThat(tasks.findAll()).hasSize(1);
	}

	@ParameterizedTest
	@ValueSource(strings = { "{}", "{\"title\": null}", "{\"title\": \"\"}", "{\"title\": \" \\u00a0 \"}" })
	void rejectsCreatingWithoutATitle(String body) throws Exception {
		post(body).andExpect(problem(HttpStatus.BAD_REQUEST, "Title is required."));
		assertThat(tasks.findAll()).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "null", "{\"title\": ", "[]", "\"a\"", "{\"title\": 123}", "{\"title\": 1.5}",
			"{\"title\": true}", "{\"title\": [\"a\"]}", "{\"title\": {}}",
			"{\"title\": \"a\", \"completed\": \"x\"}" })
	void rejectsUnreadableCreate(String body) throws Exception {
		post(body).andExpect(problem(HttpStatus.BAD_REQUEST, UNREADABLE));
		assertThat(tasks.findAll()).isEmpty();
	}

	@Test
	void updatesOnlyTheTitle() throws Exception {
		Task task = tasks.create("Buy milk");
		tasks.update(task.id(), null, true);

		patch(task.id(), "{\"title\": \" Buy bread \", \"completed\": null}").andExpect(status().isOk())
			.andExpect(isTask(new Task(task.id(), "Buy bread", true)));
	}

	@Test
	void updatesOnlyCompletedInBothDirections() throws Exception {
		Task task = tasks.create("Buy milk");

		patch(task.id(), "{\"completed\": true}").andExpect(status().isOk())
			.andExpect(isTask(new Task(task.id(), "Buy milk", true)));
		patch(task.id(), "{\"completed\": false, \"title\": null}").andExpect(status().isOk())
			.andExpect(isTask(task));
	}

	@Test
	void updatesBothFieldsAndLeavesOtherTasksAlone() throws Exception {
		Task other = tasks.create("other");
		Task task = tasks.create("Buy milk");
		Task updated = new Task(task.id(), "Buy bread", true);

		patch(task.id(), "{\"title\": \"Buy bread\", \"completed\": true}").andExpect(status().isOk())
			.andExpect(isTask(updated));
		assertThat(tasks.findAll()).containsExactly(updated, other);
	}

	@Test
	void acceptsAnUpdateThatChangesNothing() throws Exception {
		Task task = tasks.create("Buy milk");

		patch(task.id(), "{\"title\": \"Buy milk\", \"completed\": false}").andExpect(status().isOk())
			.andExpect(isTask(task));
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', quoteCharacter = '`', textBlock = """
			{}                                    | Provide a title or completed value.
			{"title": null, "completed": null}    | Provide a title or completed value.
			{"other": 1}                          | Provide a title or completed value.
			{"title": " ", "completed": true}     | Title is required.
			{"title": "new", "completed": "true"} | Failed to read request
			{"title": "new", "completed": ""}     | Failed to read request
			{"title": "new", "completed": 1}      | Failed to read request
			{"title": 123, "completed": true}     | Failed to read request
			""")
	void rejectsInvalidUpdatesWithoutChangingTheTask(String body, String detail) throws Exception {
		Task task = tasks.create("Buy milk");

		patch(task.id(), body).andExpect(problem(HttpStatus.BAD_REQUEST, detail));
		assertThat(onlyTask()).isEqualTo(task);
	}

	@Test
	void rejectsUpdatingToATitleThatIsTooLong() throws Exception {
		Task task = tasks.create("Buy milk");

		patch(task.id(), "{\"title\": \"" + "a".repeat(121) + "\", \"completed\": true}")
			.andExpect(problem(HttpStatus.BAD_REQUEST, "Title must be at most 120 characters."));
		assertThat(onlyTask()).isEqualTo(task);
	}

	@Test
	void validatesTheBodyBeforeLookingForTheTask() throws Exception {
		patch(0, "{\"title\": \"\"}").andExpect(problem(HttpStatus.BAD_REQUEST, "Title is required."));
	}

	@Test
	void deletesOnlyThatTask() throws Exception {
		Task older = tasks.create("older");
		Task deleted = tasks.create("deleted");
		Task newer = tasks.create("newer");

		mvc.perform(delete("/api/tasks/{id}", deleted.id()))
			.andExpect(status().isNoContent())
			.andExpect(content().string(""));
		assertThat(tasks.findAll()).containsExactly(newer, older);
	}

	@Test
	void neverReusesTheIdOfADeletedTask() {
		Task deleted = tasks.create("deleted");
		tasks.delete(deleted.id());

		assertThat(tasks.create("next").id()).isGreaterThan(deleted.id());
	}

	@ParameterizedTest
	@ValueSource(strings = { "GET", "PATCH", "DELETE" })
	void reportsUnknownAndNonNumericIds(String method) throws Exception {
		send(HttpMethod.valueOf(method), "/api/tasks/0", "{\"completed\": true}")
			.andExpect(problem(HttpStatus.NOT_FOUND, "Task not found."));
		send(HttpMethod.valueOf(method), "/api/tasks/abc", "{\"completed\": true}")
			.andExpect(problem(HttpStatus.BAD_REQUEST));
	}

	@Test
	void reportsWrongPathMethodAndContentType() throws Exception {
		mvc.perform(get("/api/nothing")).andExpect(problem(HttpStatus.NOT_FOUND));
		send(HttpMethod.PUT, "/api/tasks/1", "{}").andExpect(problem(HttpStatus.METHOD_NOT_ALLOWED));
		mvc.perform(request(HttpMethod.POST, "/api/tasks").contentType(MediaType.TEXT_PLAIN).content("{}"))
			.andExpect(problem(HttpStatus.UNSUPPORTED_MEDIA_TYPE));
	}

	@ParameterizedTest
	@ValueSource(strings = { "http://127.0.0.1:3000", "http://localhost:3000" })
	void allowsConfiguredOrigins(String origin) throws Exception {
		mvc.perform(get("/api/tasks").header(HttpHeaders.ORIGIN, origin))
			.andExpect(status().isOk())
			.andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin))
			.andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
	}

	@ParameterizedTest
	@CsvSource({ "POST, true", "PATCH, true", "DELETE, true", "PUT, false" })
	void preflightAllowsOnlyContractMethods(String method, boolean allowed) throws Exception {
		mvc.perform(preflight("http://127.0.0.1:3000", method))
			.andExpect(allowed ? status().isOk() : status().isForbidden());
	}

	@Test
	void rejectsOtherOrigins() throws Exception {
		mvc.perform(get("/api/tasks").header(HttpHeaders.ORIGIN, "http://evil.example"))
			.andExpect(status().isForbidden())
			.andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
		mvc.perform(preflight("http://evil.example", "DELETE")).andExpect(status().isForbidden());
	}

	private static RequestBuilder preflight(String origin, String method) {
		return options("/api/tasks/1").header(HttpHeaders.ORIGIN, origin)
			.header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, method)
			.header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, HttpHeaders.CONTENT_TYPE);
	}

	private ResultActions post(String body) throws Exception {
		return send(HttpMethod.POST, "/api/tasks", body);
	}

	private ResultActions patch(long id, String body) throws Exception {
		return send(HttpMethod.PATCH, "/api/tasks/" + id, body);
	}

	private ResultActions send(HttpMethod method, String path, String body) throws Exception {
		return mvc.perform(request(method, path).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	private Task onlyTask() {
		assertThat(tasks.findAll()).hasSize(1);
		return tasks.findAll().getFirst();
	}

	/** Matches the whole body, so a missing or extra field also fails. */
	private static ResultMatcher isTask(Task task) {
		return content().json("{\"id\": %d, \"title\": \"%s\", \"completed\": %b}".formatted(task.id(), task.title(),
				task.completed()), JsonCompareMode.STRICT);
	}

	private static ResultMatcher problem(HttpStatus expected) {
		return result -> {
			status().is(expected.value()).match(result);
			content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON).match(result);
			jsonPath("$.status").value(expected.value()).match(result);
			jsonPath("$.title").value(expected.getReasonPhrase()).match(result);
			jsonPath("$.detail").isNotEmpty().match(result);
		};
	}

	private static ResultMatcher problem(HttpStatus expected, String detail) {
		return result -> {
			problem(expected).match(result);
			jsonPath("$.detail").value(detail).match(result);
		};
	}

}
