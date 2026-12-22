package com.example.backend.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface TaskRepository extends JpaRepository<Task, Long> {

	/**
	 * Changes only what is not null, in one statement, so that simultaneous changes cannot undo each
	 * other. Clears the persistence context so that a later read sees the stored row. Returns the
	 * number of rows changed: 0 when the task does not exist.
	 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("update Task t set t.title = coalesce(:title, t.title), t.done = coalesce(:done, t.done) where t.id = :id")
	int change(long id, String title, Boolean done);

	/** Returns the number of rows removed: 0 when the task does not exist. */
	@Modifying
	@Query("delete from Task t where t.id = :id")
	int removeById(long id);

}
