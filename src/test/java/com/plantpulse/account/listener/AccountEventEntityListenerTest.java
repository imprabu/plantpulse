package com.plantpulse.account.listener;

import com.plantpulse.account.event.AccountCreatedEvent;
import com.plantpulse.account.event.AccountDeletedEvent;
import com.plantpulse.account.event.AccountUpdatedEvent;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationContext;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountEventEntityListenerTest {

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private ApplicationContext context;
    private AccountEventEntityListener listener;
    private Account account;

    @BeforeEach
    void setUp() {
        lenient().when(context.getBean(AccountRepository.class)).thenReturn(accountRepository);
        listener = new AccountEventEntityListener();
        listener.setApplicationContext(context);

        Organization org = new Organization();
        org.setId(1L);
        org.setName("Org");
        Product product = new Product();
        product.setCode("PLANTPULSE");
        product.setName("PlantPulse");

        account = new Account();
        account.setId(100L);
        account.setDomain("testdomain");
        account.setPlan(PlanType.TRIAL);
        account.setStatus(AccountStatus.ACTIVE);
        account.setCompanyName("Test Company");
        account.setRegion("IN");
        account.setOrganization(org);
        account.setProduct(product);
    }

    @AfterEach
    void tearDown() {
        listener.setApplicationContext(null);
    }

    @Test
    void createdPublishesAccountCreatedEvent() {
        listener.onAccountCreated(account);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(context, atLeastOnce()).publishEvent(captor.capture());
        assertThat(captor.getAllValues()).anySatisfy(e -> {
            assertThat(e).isInstanceOf(AccountCreatedEvent.class);
        });
    }

    @Test
    void updatePublishesChangeSetAgainstPersistedState() {
        Account old = new Account();
        old.setId(100L);
        old.setDomain("testdomain");
        old.setCompanyName("Old Company");
        old.setRegion("IN");
        when(accountRepository.findById(100L)).thenReturn(Optional.of(old));

        listener.onPreUpdate(account);
        listener.onAccountUpdated(account);
        verify(accountRepository).findById(100L);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(context, atLeastOnce()).publishEvent(captor.capture());
        AccountUpdatedEvent event = captor.getAllValues().stream()
                .filter(AccountUpdatedEvent.class::isInstance)
                .map(AccountUpdatedEvent.class::cast)
                .findFirst().orElseThrow();
        assertThat(event.getChangeSet()).containsKey("companyName");
    }

    @Test
    void deletedPublishesAccountDeletedEvent() {
        listener.onAccountDeleted(account);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(context, atLeastOnce()).publishEvent(captor.capture());
        assertThat(captor.getAllValues()).anyMatch(AccountDeletedEvent.class::isInstance);
    }

    @Test
    void withoutContextHandlersAreNoOps() {
        listener.setApplicationContext(null);

        assertThatCode(() -> {
            listener.onPreUpdate(account);
            listener.onAccountCreated(account);
            listener.onAccountUpdated(account);
            listener.onAccountDeleted(account);
        }).doesNotThrowAnyException();
    }
}
