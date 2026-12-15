package com.plantpulse.account.service.job.worker;

import com.plantpulse.account.domain.BatchJobType;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.service.KafkaEventPublisher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountEventPublisherWorkerTest {

    @Mock
    private KafkaEventPublisher kafkaEventPublisher;

    @Mock
    private AccountRepository accountRepository;

    private AccountEventPublisherWorker worker;
    private Account testAccount;

    @BeforeEach
    void setUp() {
        worker = new AccountEventPublisherWorker();
        ReflectionTestUtils.setField(worker, "kafkaEventPublisher", kafkaEventPublisher);
        ReflectionTestUtils.setField(worker, "accountRepository", accountRepository);

        Organization org = new Organization();
        org.setId(1L);
        org.setName("Test Organization");
        org.setPrimaryDomain("test.com");

        Product product = new Product();
        product.setId(1L);
        product.setCode("PLANTPULSE");
        product.setName("PlantPulse");

        testAccount = new Account();
        testAccount.setId(100L);
        testAccount.setDomain("testdomain");
        testAccount.setPlan(PlanType.TRIAL);
        testAccount.setStatus(AccountStatus.ACTIVE);
        testAccount.setIndustryType("WaterUtilities");
        testAccount.setCompanyName("Test Company");
        testAccount.setOrganization(org);
        testAccount.setProduct(product);
    }

    private static Map<String, Object> meta(String payloadType) {
        Map<String, Object> m = new HashMap<>();
        if (payloadType != null) {
            m.put("payloadType", payloadType);
        }
        return m;
    }

    @Test
    @SuppressWarnings("unchecked")
    void accountCreatedPublishesAccountInfo() throws Exception {
        when(accountRepository.findByIdWithRelations(100L)).thenReturn(Optional.of(testAccount));

        worker.doProcessJob(1L, 100L, meta("account_created"));

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(kafkaEventPublisher).publishAccountEvent(eq("account.created"), eq(100L), captor.capture());
        Map<String, Object> info = captor.getValue();
        assertThat(info).containsEntry("id", 100L)
                .containsEntry("domain", "testdomain")
                .containsEntry("productCode", "PLANTPULSE")
                .containsEntry("organizationId", 1L);
    }

    @Test
    void accountModifiedPublishesUpdatedEvent() throws Exception {
        when(accountRepository.findByIdWithRelations(100L)).thenReturn(Optional.of(testAccount));
        Map<String, Object> m = meta("account_modified");
        m.put("changeSet", Map.of("companyName", "New"));

        worker.doProcessJob(1L, 100L, m);

        verify(kafkaEventPublisher).publishAccountEvent(eq("account.updated"), eq(100L), anyMap());
    }

    @Test
    @SuppressWarnings("unchecked")
    void accountDeletedWithMissingAccountPublishesMinimalPayload() throws Exception {
        when(accountRepository.findByIdWithRelations(100L)).thenReturn(Optional.empty());

        worker.doProcessJob(1L, 100L, meta("account_deleted"));

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(kafkaEventPublisher).publishAccountEvent(eq("account.deleted"), eq(100L), captor.capture());
        assertThat(captor.getValue()).containsOnlyKeys("id");
    }

    @Test
    void missingPayloadTypeIsRejected() {
        assertThatThrownBy(() -> worker.doProcessJob(1L, 100L, meta(null)))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(kafkaEventPublisher);
    }

    @Test
    void missingAccountIdIsRejected() {
        assertThatThrownBy(() -> worker.doProcessJob(1L, null, meta("account_created")))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(kafkaEventPublisher);
    }

    @Test
    void unknownPayloadTypeIsRejected() {
        assertThatThrownBy(() -> worker.doProcessJob(1L, 100L, meta("bogus")))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(kafkaEventPublisher);
    }

    @Test
    void publisherFailureIsWrapped() {
        when(accountRepository.findByIdWithRelations(100L)).thenReturn(Optional.of(testAccount));
        doThrow(new IllegalStateException("down")).when(kafkaEventPublisher)
                .publishAccountEvent(anyString(), anyLong(), anyMap());

        assertThatThrownBy(() -> worker.doProcessJob(1L, 100L, meta("account_created")))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("account.created");
    }

    @Test
    void jobTypeIsAccountEventPublish() {
        assertThat(worker.getJobType()).isEqualTo(BatchJobType.ACCOUNT_EVENT_PUBLISH);
    }
}
