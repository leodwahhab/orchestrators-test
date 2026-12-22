package com.example.backend.task;

record TaskResponse(long id, String title, boolean done) {

	static TaskResponse from(Task task) {
		return new TaskResponse(task.getId(), task.getTitle(), task.isDone());
	}

}
