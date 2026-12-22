package com.example.backend;

import java.io.IOException;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class BackEndApplicationTests {

	@Test
	void contextLoads() {
	}

	/** Reads the file itself, because the test profile overrides the datasource URL. */
	@Test
	void shipsWithLoopbackBindingAndImmediateWrites() throws IOException {
		var shipped = PropertiesLoaderUtils.loadProperties(new ClassPathResource("application.properties"));

		assertThat(shipped.getProperty("server.address")).isEqualTo("127.0.0.1");
		assertThat(shipped.getProperty("spring.datasource.url")).contains("WRITE_DELAY=0");
	}

}
