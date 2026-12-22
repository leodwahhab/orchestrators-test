package com.example.backend.task;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;

class TaskServiceTest {

	private final TaskRepository repository = mock(TaskRepository.class);

	private final TaskService service = new TaskService(repository);

	@Test
	void updateStripsTheTitleBeforeSavingItAndAnswersWithTheStoredTask() {
		when(repository.change(1, "Buy milk", null)).thenReturn(1);
		when(repository.findById(1L)).thenReturn(Optional.of(mock(Task.class)));

		service.update(1, "\u2003 Buy milk \n", null);

		verify(repository).change(1, "Buy milk", null);
		verify(repository).findById(1L);
	}

	@Test
	void lengthLimitAppliesAfterStripping() {
		String title = "a".repeat(200);
		when(repository.save(any(Task.class))).thenReturn(mock(Task.class));

		service.create(" " + title + " ");

		assertThatThrownBy(() -> service.create(title + "a"))
				.hasMessageContaining("Title must be at most 200 characters");
	}

	@Test
	void invalidInputNeverReachesTheDatabase() {
		assertThatThrownBy(() -> service.create(null)).hasMessageContaining("Title is required");
		assertThatThrownBy(() -> service.create("  ")).hasMessageContaining("Title is required");
		assertThatThrownBy(() -> service.update(1, "  ", true)).hasMessageContaining("Title is required");
		assertThatThrownBy(() -> service.update(1, null, null)).hasMessageContaining("Title or done is required");

		verifyNoInteractions(repository);
	}

	@Test
	void changingAMissingTaskIsNotFound() {
		when(repository.change(9, null, true)).thenReturn(0);
		when(repository.removeById(9)).thenReturn(0);

		assertThatThrownBy(() -> service.update(9, null, true)).hasMessageContaining("Task not found");
		assertThatThrownBy(() -> service.delete(9)).hasMessageContaining("Task not found");
	}

}
