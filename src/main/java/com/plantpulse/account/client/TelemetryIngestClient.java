package com.plantpulse.account.client;

import com.plantpulse.account.config.TelemetryIngestProperties;
import com.plantpulse.account.exception.TelemetryAccountProvisionException;
import com.plantpulse.account.model.Account;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

/**
 * Synchronous PlantPulse → ingest account provisioning.
 */
@Component
public class TelemetryIngestClient {

    private static final Logger logger = LoggerFactory.getLogger(TelemetryIngestClient.class);

    private final RestTemplate restTemplate;
    private final TelemetryIngestProperties properties;

    public TelemetryIngestClient(RestTemplate restTemplate, TelemetryIngestProperties properties) {
        this.restTemplate = restTemplate;
        this.properties = properties;
    }

    public void provisionAccount(Account account) {
        if (account == null || account.getId() == null) {
            throw new TelemetryAccountProvisionException();
        }
        String base = properties.getBaseUrl() == null ? "" : properties.getBaseUrl().replaceAll("/$", "");
        String url = base + "/internal/accounts";

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("accountId", account.getId());
        body.put("domain", account.getDomain());
        body.put("status", account.getStatus() != null ? account.getStatus().name() : "ACTIVE");
        body.put("plan", account.getPlan() != null ? account.getPlan().name() : null);
        body.put("bundleType", account.getBundleType());

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(properties.getS2sToken() == null ? "" : properties.getS2sToken());

        try {
            ResponseEntity<Map> response = restTemplate.postForEntity(
                    url,
                    new HttpEntity<>(body, headers),
                    Map.class
            );
            if (!response.getStatusCode().is2xxSuccessful()) {
                logger.error("Ingest account provision failed for account {}: HTTP {}",
                        account.getId(), response.getStatusCode());
                throw new TelemetryAccountProvisionException();
            }
            logger.info("Ingest account provisioned for account {}", account.getId());
        } catch (TelemetryAccountProvisionException ex) {
            throw ex;
        } catch (RestClientException ex) {
            logger.error("Ingest account provision failed for account {}: {}",
                    account.getId(), ex.getMessage(), ex);
            throw new TelemetryAccountProvisionException();
        }
    }
}
