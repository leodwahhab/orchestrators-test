package com.example.backend.task;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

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

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Task create(@RequestBody TaskRequest request) {
		return tasks.create(TaskTitle.normalize(request.title()));
	}

	@PatchMapping("/{id}")
	Task update(@PathVariable long id, @RequestBody TaskRequest request) {
		if (request.title() == null && request.completed() == null) {
			throw new InvalidTaskException("Provide a title or completed value.");
		}
		String title = request.title() == null ? null : TaskTitle.normalize(request.title());
		if (!tasks.update(id, title, request.completed())) {
			throw new TaskNotFoundException();
		}
		return get(id);
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@PathVariable long id) {
		if (!tasks.delete(id)) {
			throw new TaskNotFoundException();
		}
	}

}
