package com.example.backend.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;

class TaskServiceTest {

	private final TaskRepository repository = mock(TaskRepository.class);

	private final TaskService service = new TaskService(repository);

	@Test
	void updateStripsTheTitleBeforeSavingIt() {
		when(repository.replace(1, "Buy milk", true)).thenReturn(1);

		TaskResponse updated = service.update(1, "\u2003 Buy milk \n", true);

		assertThat(updated).isEqualTo(new TaskResponse(1, "Buy milk", true));
		verify(repository).replace(1, "Buy milk", true);
	}

	@Test
	void lengthLimitAppliesAfterStripping() {
		String title = "a".repeat(200);
		when(repository.replace(1, title, false)).thenReturn(1);

		assertThat(service.update(1, " " + title + " ", false).title()).isEqualTo(title);
		assertThatThrownBy(() -> service.create(title + "a"))
				.hasMessageContaining("Title must be at most 200 characters");
	}

	@Test
	void invalidInputNeverReachesTheDatabase() {
		assertThatThrownBy(() -> service.create(null)).hasMessageContaining("Title is required");
		assertThatThrownBy(() -> service.create("  ")).hasMessageContaining("Title is required");
		assertThatThrownBy(() -> service.update(1, "x", null)).hasMessageContaining("Done is required");

		verifyNoInteractions(repository);
	}

	@Test
	void changingAMissingTaskIsNotFound() {
		when(repository.replace(any(Long.class), any(), any(Boolean.class))).thenReturn(0);
		when(repository.removeById(9)).thenReturn(0);

		assertThatThrownBy(() -> service.update(9, "x", true)).hasMessageContaining("Task not found");
		assertThatThrownBy(() -> service.delete(9)).hasMessageContaining("Task not found");
	}

}
