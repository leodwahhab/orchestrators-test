package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.client.RestTestClient;

class TaskPersistenceTests {

	@Test
	void taskIsStillThereAfterARestart(@TempDir Path directory) {
		String databaseUrl = "--spring.datasource.url=jdbc:h2:file:" + directory.resolve("todo");

		try (ConfigurableApplicationContext firstRun = start(databaseUrl)) {
			client(firstRun).post().uri("/api/tasks")
					.contentType(MediaType.APPLICATION_JSON)
					.body("{\"title\":\"Survive the restart\"}")
					.exchange()
					.expectStatus().isCreated();
		}
		assertThat(directory.resolve("todo.mv.db")).exists();

		try (ConfigurableApplicationContext secondRun = start(databaseUrl)) {
			client(secondRun).get().uri("/api/tasks")
					.exchange()
					.expectStatus().isOk()
					.expectBody()
					.jsonPath("$.length()").isEqualTo(1)
					.jsonPath("$[0].title").isEqualTo("Survive the restart");
		}
	}

	private static ConfigurableApplicationContext start(String databaseUrl) {
		return SpringApplication.run(BackEndApplication.class, "--server.port=0", databaseUrl);
	}

	private static RestTestClient client(ConfigurableApplicationContext context) {
		String port = context.getEnvironment().getRequiredProperty("local.server.port");
		return RestTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();
	}

}
