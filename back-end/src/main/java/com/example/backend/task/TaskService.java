package com.example.backend.task;

import java.util.List;
import java.util.regex.Pattern;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class TaskService {

	/**
	 * Only characters that draw nothing: every kind of space (also no-break), control and format
	 * characters (such as zero-width ones), variation selectors, blank fillers and blank Braille.
	 */
	private static final Pattern LOOKS_BLANK = Pattern.compile(
			"[\\p{IsWhite_Space}\\p{Cc}\\p{Cf}\\x{034F}\\x{115F}\\x{1160}\\x{17B4}\\x{17B5}\\x{180B}-\\x{180F}"
					+ "\\x{2800}\\x{3164}\\x{FE00}-\\x{FE0F}\\x{FFA0}\\x{E0100}-\\x{E01EF}]*+");

	private final TaskRepository repository;

	TaskService(TaskRepository repository) {
		this.repository = repository;
	}

	List<TaskResponse> findAll() {
		return repository.findAll(Sort.by("id")).stream().map(TaskResponse::from).toList();
	}

	TaskResponse create(String title) {
		return TaskResponse.from(repository.save(new Task(validTitle(title))));
	}

	/** A null title or done means: leave it as it is. */
	@Transactional
	public TaskResponse update(long id, String title, Boolean done) {
		if (title == null && done == null) {
			throw badRequest("Title or done is required");
		}
		String newTitle = title == null ? null : validTitle(title);
		if (repository.change(id, newTitle, done) == 0) {
			throw notFound();
		}
		return repository.findById(id).map(TaskResponse::from).orElseThrow(TaskService::notFound);
	}

	@Transactional
	public void delete(long id) {
		if (repository.removeById(id) == 0) {
			throw notFound();
		}
	}

	private static String validTitle(String title) {
		if (title == null || LOOKS_BLANK.matcher(title).matches()) {
			throw badRequest("Title is required");
		}
		String stripped = title.strip();
		if (stripped.codePointCount(0, stripped.length()) > Task.MAX_TITLE_LENGTH) {
			throw badRequest("Title must be at most " + Task.MAX_TITLE_LENGTH + " characters");
		}
		return stripped;
	}

	private static ResponseStatusException badRequest(String detail) {
		return new ResponseStatusException(HttpStatus.BAD_REQUEST, detail);
	}

	private static ResponseStatusException notFound() {
		return new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found");
	}

}
