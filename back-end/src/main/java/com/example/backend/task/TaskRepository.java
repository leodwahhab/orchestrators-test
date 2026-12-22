package com.example.backend.task;

import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
class TaskRepository {

	private final JdbcClient jdbc;

	TaskRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Newest first: ids only increase. */
	List<Task> findAll() {
		return jdbc.sql("SELECT id, title, completed FROM task ORDER BY id DESC").query(Task.class).list();
	}

	Optional<Task> findById(long id) {
		return jdbc.sql("SELECT id, title, completed FROM task WHERE id = :id")
			.param("id", id)
			.query(Task.class)
			.optional();
	}

	Task create(String title) {
		var keyHolder = new GeneratedKeyHolder();
		jdbc.sql("INSERT INTO task (title) VALUES (:title)").param("title", title).update(keyHolder, "id");
		return new Task(keyHolder.getKeyAs(Long.class), title, false);
	}

	/**
	 * Changes only the non-null fields, in one statement, so concurrent updates of different
	 * fields do not undo each other.
	 */
	Optional<Task> update(long id, String title, Boolean completed) {
		jdbc.sql("""
				UPDATE task
				SET title = COALESCE(:title, title), completed = COALESCE(:completed, completed)
				WHERE id = :id
				""").param("title", title).param("completed", completed).param("id", id).update();
		return findById(id);
	}

	/** Returns whether the task existed. */
	boolean delete(long id) {
		return jdbc.sql("DELETE FROM task WHERE id = :id").param("id", id).update() > 0;
	}

}
