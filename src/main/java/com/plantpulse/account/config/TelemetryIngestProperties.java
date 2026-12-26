package com.plantpulse.account.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "plantpulse.ingest")
public class TelemetryIngestProperties {

    /** MessageService / telemetry-ingest base URL, no trailing slash. */
    private String baseUrl = "http://127.0.0.1:3001";

    /** Shared S2S token sent as Authorization Bearer to POST /internal/accounts. */
    private String s2sToken = "local-ingest-s2s";

    /** Upsert existing PlantPulse accounts into ingest on API startup. */
    private boolean backfillOnStartup = true;

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getS2sToken() {
        return s2sToken;
    }

    public void setS2sToken(String s2sToken) {
        this.s2sToken = s2sToken;
    }

    public boolean isBackfillOnStartup() {
        return backfillOnStartup;
    }

    public void setBackfillOnStartup(boolean backfillOnStartup) {
        this.backfillOnStartup = backfillOnStartup;
    }
}
