package com.example.backend.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface TaskRepository extends JpaRepository<Task, Long> {

	/** Returns the number of rows changed: 0 when the task does not exist. */
	@Modifying
	@Query("update Task t set t.title = :title, t.done = :done where t.id = :id")
	int replace(long id, String title, boolean done);

	/** Returns the number of rows removed: 0 when the task does not exist. */
	@Modifying
	@Query("delete from Task t where t.id = :id")
	int removeById(long id);

}
