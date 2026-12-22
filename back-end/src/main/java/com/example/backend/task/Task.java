package com.example.backend.task;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "task")
class Task {

	static final int MAX_TITLE_LENGTH = 200;

	/** Storage units, not the limit: the database counts an emoji as two. */
	private static final int TITLE_COLUMN_LENGTH = 400;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = TITLE_COLUMN_LENGTH)
	private String title;

	@Column(nullable = false)
	private boolean done;

	protected Task() {
	}

	Task(String title) {
		this.title = title;
	}

	Long getId() {
		return id;
	}

	String getTitle() {
		return title;
	}

	boolean isDone() {
		return done;
	}

}
