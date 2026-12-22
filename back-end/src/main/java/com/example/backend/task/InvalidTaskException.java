package com.example.backend.task;

/** The message is returned to the client. */
public class InvalidTaskException extends RuntimeException {

	public InvalidTaskException(String message) {
		super(message);
	}

}
