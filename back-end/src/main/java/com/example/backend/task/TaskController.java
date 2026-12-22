package com.example.backend.task;

import java.net.URI;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Bodies are read as maps so that missing, null and wrongly typed fields can be told apart.
 * Only JSON is accepted: Spring would also fill a map from an HTML form, which other websites
 * can submit without a CORS preflight. Declaring what the write endpoints produce makes Spring
 * refuse an unacceptable Accept header before anything is saved.
 */
@RestController
@RequestMapping("/api/tasks")
class TaskController {

	private final TaskRepository tasks;

	TaskController(TaskRepository tasks) {
		this.tasks = tasks;
	}

	@GetMapping
	List<Task> list() {
		return tasks.findAll();
	}

	@GetMapping("/{id}")
	Task get(@PathVariable long id) {
		return tasks.findById(id).orElseThrow(TaskNotFoundException::new);
	}

	@PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
	ResponseEntity<Task> create(@RequestBody Map<String, Object> body) {
		Task task = tasks.create(TaskInput.forCreate(body).title());
		return ResponseEntity.created(URI.create("/api/tasks/" + task.id())).body(task);
	}

	@PatchMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE,
			produces = MediaType.APPLICATION_JSON_VALUE)
	Task update(@PathVariable long id, @RequestBody Map<String, Object> body) {
		TaskInput input = TaskInput.forUpdate(body);
		return tasks.update(id, input.title(), input.completed()).orElseThrow(TaskNotFoundException::new);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@PathVariable long id) {
		if (!tasks.delete(id)) {
			throw new TaskNotFoundException();
		}
	}

}
