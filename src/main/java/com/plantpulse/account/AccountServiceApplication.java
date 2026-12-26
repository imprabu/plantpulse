package com.plantpulse.account;

import com.plantpulse.account.config.ChannelAuthConfig;
import com.plantpulse.account.config.TelemetryIngestProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties({ChannelAuthConfig.class, TelemetryIngestProperties.class})
public class AccountServiceApplication {

	public static void main(String[] args) {
		SpringApplication.run(AccountServiceApplication.class, args);
	}

}
