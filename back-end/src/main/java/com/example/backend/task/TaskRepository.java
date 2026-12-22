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
		var key = new GeneratedKeyHolder();
		jdbc.sql("INSERT INTO task (title) VALUES (:title)").param("title", title).update(key, "id");
		return new Task(key.getKeyAs(Long.class), title, false);
	}

	/**
	 * Null fields are left unchanged. A single statement, so concurrent changes to different
	 * fields of one task both survive.
	 */
	boolean update(long id, String title, Boolean completed) {
		return jdbc.sql("""
				UPDATE task
				SET title = COALESCE(:title, title), completed = COALESCE(:completed, completed)
				WHERE id = :id
				""").param("title", title).param("completed", completed).param("id", id).update() > 0;
	}

	boolean delete(long id) {
		return jdbc.sql("DELETE FROM task WHERE id = :id").param("id", id).update() > 0;
	}

}
