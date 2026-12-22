package com.example.backend.task;

import java.util.List;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class TaskService {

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

	@Transactional
	public TaskResponse update(long id, String title, Boolean done) {
		String newTitle = validTitle(title);
		if (done == null) {
			throw badRequest("Done is required");
		}
		if (repository.replace(id, newTitle, done) == 0) {
			throw notFound();
		}
		return new TaskResponse(id, newTitle, done);
	}

	@Transactional
	public void delete(long id) {
		if (repository.removeById(id) == 0) {
			throw notFound();
		}
	}

	private static String validTitle(String title) {
		if (title == null || title.isBlank()) {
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
