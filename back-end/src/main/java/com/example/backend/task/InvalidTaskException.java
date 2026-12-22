package com.example.backend.task;

/** The request breaks a task rule. The message is shown to the client. */
class InvalidTaskException extends RuntimeException {

	InvalidTaskException(String message) {
		super(message);
	}

}
