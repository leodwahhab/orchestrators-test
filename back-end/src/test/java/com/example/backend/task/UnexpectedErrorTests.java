package com.example.backend.task;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageNotWritableException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TaskController.class)
@ExtendWith(OutputCaptureExtension.class)
class UnexpectedErrorTests {

	@Autowired
	private MockMvc mvc;

	@MockitoBean
	private TaskRepository tasks;

	@Test
	void unexpectedErrorIsLoggedButNotExposed(CapturedOutput output) throws Exception {
		assertHidden(new IllegalStateException("secret cause"), output);
	}

	@Test
	void serverErrorRaisedBySpringIsLoggedButNotExposed(CapturedOutput output) throws Exception {
		assertHidden(new HttpMessageNotWritableException("secret cause"), output);
	}

	private void assertHidden(RuntimeException failure, CapturedOutput output) throws Exception {
		given(tasks.findAll()).willThrow(failure);

		mvc.perform(get("/api/tasks"))
			.andExpect(status().isInternalServerError())
			.andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
			.andExpect(content().json("""
					{"title": "Internal Server Error", "status": 500,
					 "detail": "Something went wrong. Please try again."}
					""", JsonCompareMode.STRICT));

		assertThat(output).contains("secret cause");
	}

}
