package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.CreateIntegrationRequest;
import com.plantpulse.account.dto.HaltResumeRequest;
import com.plantpulse.account.dto.IntegrationBindingDto;
import com.plantpulse.account.dto.IntegrationResponse;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.*;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.IntegrationSecretCrypto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IntegrationServiceImplTest {

    @Mock private IntegrationRepository integrationRepository;
    @Mock private IntegrationSecretRepository integrationSecretRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private GroupRepository groupRepository;
    @Mock private DeviceIoMappingRepository deviceIoMappingRepository;
    @Mock private AuthorizationService authorizationService;
    @Mock private IntegrationSecretCrypto secretCrypto;

    @InjectMocks
    private IntegrationServiceImpl integrationService;

    private Account account;
    private Group group;

    @BeforeEach
    void setUp() {
        account = new Account();
        account.setId(1L);
        group = new Group();
        group.setId(100L);
        group.setCode("PLANT-01");
        group.setAccount(account);
    }

    @Test
    void haltAndResumeTogglePushStatus() {
        Integration integration = new Integration();
        integration.setId(400L);
        integration.setAccount(account);
        integration.setName("PCB");
        integration.setType(IntegrationType.PCB_ODAMS);
        integration.setPushMode(IntegrationPushMode.PCB_15MIN);
        integration.setPushStatus(IntegrationPushStatus.ACTIVE);
        integration.setLifecycle(IntegrationLifecycle.ACTIVE);

        when(integrationRepository.findByIdAndAccountId(integration.getId(), 1L)).thenReturn(Optional.of(integration));
        when(integrationRepository.save(any(Integration.class))).thenAnswer(inv -> inv.getArgument(0));
        when(integrationSecretRepository.findByIntegrationId(integration.getId())).thenReturn(List.of());

        HaltResumeRequest halt = new HaltResumeRequest();
        halt.setReason("Maintenance");
        IntegrationResponse halted = integrationService.halt(1L, 10L, integration.getId(), halt);
        assertEquals("HALTED", halted.getPushStatus());
        assertTrue(halted.getLastPushStatusSummary().contains("Maintenance"));

        IntegrationResponse resumed = integrationService.resume(1L, 10L, integration.getId(), null);
        assertEquals("ACTIVE", resumed.getPushStatus());
    }

    @Test
    void archiveExcludedFromDefaultList() {
        Integration active = new Integration();
        active.setId(401L);
        active.setAccount(account);
        active.setName("REST");
        active.setType(IntegrationType.CUSTOM_REST);
        active.setPushMode(IntegrationPushMode.ON_EVERY_ACCEPTED);
        active.setPushStatus(IntegrationPushStatus.ACTIVE);
        active.setLifecycle(IntegrationLifecycle.ACTIVE);

        when(integrationRepository.findByAccountIdAndLifecycleOrderByNameAsc(1L, IntegrationLifecycle.ACTIVE))
                .thenReturn(List.of(active));
        when(integrationSecretRepository.findByIntegrationId(active.getId())).thenReturn(List.of());

        List<IntegrationResponse> listed = integrationService.list(1L, null, false, true);
        assertEquals(1, listed.size());
        assertEquals("REST", listed.get(0).getName());
    }

    @Test
    void createMasksSecretsForPeopleResponse() {
        CreateIntegrationRequest request = new CreateIntegrationRequest();
        request.setName("Custom Hook");
        request.setType("CUSTOM_REST");
        request.setConfig(Map.of("url", "https://example.com/hook"));
        request.setBindings(List.of(IntegrationBindingDto.builder().groupCode("PLANT-01").build()));
        request.setSecrets(Map.of("bearer_token", "super-secret"));

        lenient().when(accountRepository.findById(1L)).thenReturn(Optional.of(account));
        lenient().when(groupRepository.findByAccountIdAndCode(1L, "PLANT-01")).thenReturn(Optional.of(group));
        lenient().when(authorizationService.hasGroupAccess(10L, 1L, group.getId().toString(), "PLANT-01")).thenReturn(true);
        lenient().when(deviceIoMappingRepository.findEnabledInternalKeysByAccountId(1L)).thenReturn(List.of());
        lenient().when(integrationRepository.save(any(Integration.class))).thenAnswer(inv -> {
            Integration i = inv.getArgument(0);
            if (i.getId() == null) {
                i.setId(402L);
            }
            return i;
        });
        lenient().when(secretCrypto.encrypt("super-secret")).thenReturn("cipher");
        lenient().when(integrationSecretRepository.findByIntegrationIdAndKeyName(any(), eq("bearer_token")))
                .thenReturn(Optional.empty());
        lenient().when(integrationSecretRepository.save(any(IntegrationSecret.class))).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(integrationSecretRepository.findByIntegrationId(any())).thenAnswer(inv -> {
            IntegrationSecret secret = new IntegrationSecret();
            secret.setKeyName("bearer_token");
            secret.setCiphertext("cipher");
            return List.of(secret);
        });

        IntegrationResponse response = integrationService.create(1L, 10L, request);
        assertEquals("****", response.getSecrets().get("bearer_token"));
        verify(secretCrypto).encrypt("super-secret");
        verify(secretCrypto, never()).decrypt(any());
    }
}
