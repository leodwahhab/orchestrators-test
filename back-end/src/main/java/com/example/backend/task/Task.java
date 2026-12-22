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

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	// Twice the limit: the database counts a character outside the basic plane (an emoji) as two
	@Column(nullable = false, length = 2 * MAX_TITLE_LENGTH)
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
