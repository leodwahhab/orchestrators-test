package com.example.backend.task;

class TaskNotFoundException extends RuntimeException {

	TaskNotFoundException() {
		super("Task not found.");
	}

}
