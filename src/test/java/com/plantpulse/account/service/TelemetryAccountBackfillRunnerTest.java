package com.plantpulse.account.service;

import com.plantpulse.account.client.TelemetryIngestClient;
import com.plantpulse.account.config.TelemetryIngestProperties;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.repository.AccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TelemetryAccountBackfillRunnerTest {

    @Test
    void backfillProvisionsActiveAccounts() {
        TelemetryIngestProperties properties = new TelemetryIngestProperties();
        properties.setBackfillOnStartup(true);
        AccountRepository accounts = mock(AccountRepository.class);
        TelemetryIngestClient client = mock(TelemetryIngestClient.class);
        Account account = new Account();
        account.setId(1L);
        when(accounts.findAllByStatusWithRelations(AccountStatus.ACTIVE)).thenReturn(List.of(account));

        new TelemetryAccountBackfillRunner(properties, accounts, client)
                .run(new DefaultApplicationArguments());

        verify(client).provisionAccount(account);
    }

    @Test
    void backfillSkippedWhenDisabled() {
        TelemetryIngestProperties properties = new TelemetryIngestProperties();
        properties.setBackfillOnStartup(false);
        AccountRepository accounts = mock(AccountRepository.class);
        TelemetryIngestClient client = mock(TelemetryIngestClient.class);

        new TelemetryAccountBackfillRunner(properties, accounts, client)
                .run(new DefaultApplicationArguments());

        verify(accounts, never()).findAllByStatusWithRelations(AccountStatus.ACTIVE);
    }
}
