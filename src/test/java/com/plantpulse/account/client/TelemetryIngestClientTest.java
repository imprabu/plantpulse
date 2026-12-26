package com.plantpulse.account.client;

import com.plantpulse.account.config.TelemetryIngestProperties;
import com.plantpulse.account.exception.TelemetryAccountProvisionException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.model.PlanType;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class TelemetryIngestClientTest {

    private RestTemplate restTemplate;
    private MockRestServiceServer server;
    private TelemetryIngestClient client;

    @BeforeEach
    void setUp() {
        restTemplate = new RestTemplate();
        server = MockRestServiceServer.createServer(restTemplate);
        TelemetryIngestProperties properties = new TelemetryIngestProperties();
        properties.setBaseUrl("http://ingest.test");
        properties.setS2sToken("test-ingest-s2s");
        client = new TelemetryIngestClient(restTemplate, properties);
    }

    @Test
    void provisionPostsLongAccountId() {
        server.expect(requestTo("http://ingest.test/internal/accounts"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer test-ingest-s2s"))
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(content().json("""
                        {"accountId":42,"domain":"acmeplant","status":"ACTIVE","plan":"TRIAL","bundleType":"PLANT_MONITORING"}
                        """))
                .andRespond(withSuccess("{\"accountId\":42}", MediaType.APPLICATION_JSON));

        client.provisionAccount(account());
        server.verify();
    }

    @Test
    void provisionFailureIsFailClosed() {
        server.expect(requestTo("http://ingest.test/internal/accounts"))
                .andRespond(withServerError());

        assertThatThrownBy(() -> client.provisionAccount(account()))
                .isInstanceOf(TelemetryAccountProvisionException.class);
    }

    private static Account account() {
        Account account = new Account();
        account.setId(42L);
        account.setDomain("acmeplant");
        account.setStatus(AccountStatus.ACTIVE);
        account.setPlan(PlanType.TRIAL);
        account.setBundleType("PLANT_MONITORING");
        return account;
    }
}
