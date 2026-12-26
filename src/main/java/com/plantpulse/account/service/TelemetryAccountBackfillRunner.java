package com.plantpulse.account.service;

import com.plantpulse.account.client.TelemetryIngestClient;
import com.plantpulse.account.config.TelemetryIngestProperties;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.repository.AccountRepository;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Best-effort upsert of existing PlantPulse accounts into ingest after boot.
 * Signup itself stays fail-closed; startup backfill logs and continues so a
 * down ingest process does not block the PlantPulse API.
 */
@Component
public class TelemetryAccountBackfillRunner implements ApplicationRunner {

    private static final Logger logger = LoggerFactory.getLogger(TelemetryAccountBackfillRunner.class);

    private final TelemetryIngestProperties properties;
    private final AccountRepository accountRepository;
    private final TelemetryIngestClient ingestClient;

    public TelemetryAccountBackfillRunner(
            TelemetryIngestProperties properties,
            AccountRepository accountRepository,
            TelemetryIngestClient ingestClient
    ) {
        this.properties = properties;
        this.accountRepository = accountRepository;
        this.ingestClient = ingestClient;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!properties.isBackfillOnStartup()) {
            logger.info("Ingest account backfill skipped (plantpulse.ingest.backfill-on-startup=false)");
            return;
        }
        List<Account> accounts = accountRepository.findAllByStatusWithRelations(AccountStatus.ACTIVE);
        int ok = 0;
        int failed = 0;
        for (Account account : accounts) {
            try {
                ingestClient.provisionAccount(account);
                ok++;
            } catch (Exception ex) {
                failed++;
                logger.warn("Ingest account backfill failed for account {}: {}",
                        account.getId(), ex.getMessage());
            }
        }
        logger.info("Ingest account backfill finished: {} upserted, {} failed, {} active accounts",
                ok, failed, accounts.size());
    }
}
