package com.example.backend.task;

/** The message is returned to the client. */
public class TaskNotFoundException extends RuntimeException {

	public TaskNotFoundException() {
		super("Task not found.");
	}

}
