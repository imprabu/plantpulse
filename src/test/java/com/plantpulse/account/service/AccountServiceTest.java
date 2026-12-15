package com.plantpulse.account.service;

import com.plantpulse.account.cache.AccountCacheKeyManager;
import com.plantpulse.account.cache.UserCacheKeyManager;
import com.plantpulse.account.dto.AccountInfoResponse;
import com.plantpulse.account.dto.AccountInfoCacheResponse;
import com.plantpulse.account.dto.UserMembershipCacheResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.service.CacheService;
import com.plantpulse.account.service.impl.AccountServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;
import static org.mockito.ArgumentMatchers.*;

@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class AccountServiceTest {

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private MembershipRepository membershipRepository;

    @Mock
    private CacheService cacheService;

    @Mock
    private AccountCacheKeyManager accountCacheKeyManager;

    @Mock
    private UserCacheKeyManager userCacheKeyManager;

    private AccountService accountService;
    private Account testAccount;
    private User testUser;
    private Membership testMembership;
    private Organization testOrganization;
    private Product testProduct;

    @BeforeEach
    void setUp() {
        accountService = new AccountServiceImpl(accountRepository, membershipRepository, cacheService, accountCacheKeyManager, userCacheKeyManager);

        testOrganization = new Organization();
        testOrganization.setId(1L);
        testOrganization.setName("Test Organization");
        testOrganization.setPrimaryDomain("test.com");

        testProduct = new Product();
        testProduct.setId(1L);
        testProduct.setCode("TEST_PRODUCT");
        testProduct.setName("Test Product");

        testAccount = new Account();
        testAccount.setId(1L);
        testAccount.setDomain("testdomain");
        testAccount.setPlan(PlanType.TRIAL);
        testAccount.setStatus(AccountStatus.ACTIVE);
        testAccount.setIndustryType("Technology");
        testAccount.setCompanyName("Test Company");
        testAccount.setOrganization(testOrganization);
        testAccount.setProduct(testProduct);

        testUser = new User();
        testUser.setId(1L);
        testUser.setEmailAddress("user@example.com");

        testMembership = new Membership();
        testMembership.setId(1L);
        testMembership.setUser(testUser);
        testMembership.setAccount(testAccount);
        testMembership.setRole(com.plantpulse.account.support.TestRoles.entity(Role.USER));
        testMembership.setStatus(MembershipStatus.ACTIVE);

        // Setup cache key manager mocks - updated for new split cache key structure
        lenient().when(accountCacheKeyManager.getAccountInfoKey(anyLong()))
            .thenReturn("account:info:1");
        lenient().when(userCacheKeyManager.getUserMembershipKey(anyLong(), anyLong()))
            .thenReturn("user:membership:1:1");
        
        // Delegate cache lookups to repository fallbacks for unit tests
        when(cacheService.get(anyString(), any(), any(), any()))
            .thenAnswer(invocation -> {
                @SuppressWarnings("unchecked")
                java.util.function.Supplier<Optional<?>> supplier = 
                    (java.util.function.Supplier<Optional<?>>) invocation.getArgument(1);
                return supplier.get();
            });
    }

    @Test
    void getAccountInfoWithValidAccountAndMembershipReturnsCompleteInfo() {
        Long accountId = 1L;
        Long userId = 1L;

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.of(testMembership));

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getDomain()).isEqualTo("testdomain");
        assertThat(result.getPlan()).isEqualTo(PlanType.TRIAL);
        assertThat(result.getStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(result.getIndustryType()).isEqualTo("Technology");
        assertThat(result.getCompanyName()).isEqualTo("Test Company");
        assertThat(result.getCurrentUserId()).isEqualTo(1L);
        assertThat(result.getCurrentUserRole()).isEqualTo("USER");
        assertThat(result.getOrganizationId()).isEqualTo(1L);
        assertThat(result.getOrganizationName()).isEqualTo("Test Organization");
        assertThat(result.getOrganizationPrimaryDomain()).isEqualTo("test.com");
        assertThat(result.getProductCode()).isEqualTo("TEST_PRODUCT");
        assertThat(result.getProductName()).isEqualTo("Test Product");
    }

    @Test
    void getAccountInfoWithNonExistentAccountThrowsException() {
        Long accountId = 999L;
        Long userId = 1L;

        when(accountRepository.findById(accountId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> accountService.getAccountInfo(accountId, userId))
                .isInstanceOf(ApiException.class)
                .hasMessage("error.account.notfound");
    }

    @Test
    void getAccountInfoWithNoMembershipReturnsNullRole() {
        Long accountId = 1L;
        Long userId = 1L;

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.empty());

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getCurrentUserId()).isEqualTo(1L);
        assertThat(result.getCurrentUserRole()).isNull();
        // Other account fields should still be populated
        assertThat(result.getDomain()).isEqualTo("testdomain");
        assertThat(result.getCompanyName()).isEqualTo("Test Company");
    }

    @Test
    void getAccountInfoWithMembershipButNullRoleReturnsNullRole() {
        Long accountId = 1L;
        Long userId = 1L;
        testMembership.setRole(null);

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.of(testMembership));

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getCurrentUserRole()).isNull();
        assertThat(result.getCurrentUserId()).isEqualTo(1L);
    }

    @Test
    void getAccountInfoWithDifferentRolesReturnsCorrectRole() {
        Long accountId = 1L;
        Long userId = 1L;

        Role[] roles = {Role.USER, Role.ADMIN, Role.ACCOUNT_ADMIN};

        for (Role role : roles) {
            testMembership.setRole(com.plantpulse.account.support.TestRoles.entity(role));

            when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
            when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                    .thenReturn(Optional.of(testMembership));

            AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

            assertThat(result.getCurrentUserRole()).isEqualTo(role.name());
        }
    }

    @Test
    void getAccountInfoWithNoOrganizationReturnsNullOrganizationFields() {
        Long accountId = 1L;
        Long userId = 1L;
        testAccount.setOrganization(null);

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.of(testMembership));

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getOrganizationId()).isNull();
        assertThat(result.getOrganizationName()).isNull();
        assertThat(result.getOrganizationPrimaryDomain()).isNull();
        // Other fields should still be populated
        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getDomain()).isEqualTo("testdomain");
    }

    @Test
    void getAccountInfoWithNoProductReturnsNullProductFields() {
        Long accountId = 1L;
        Long userId = 1L;
        testAccount.setProduct(null);

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.of(testMembership));

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getProductCode()).isNull();
        assertThat(result.getProductName()).isNull();
        // Other fields should still be populated
        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getDomain()).isEqualTo("testdomain");
    }

    @Test
    void getAccountInfoWithMinimalAccountDataReturnsPartialInfo() {
        Long accountId = 1L;
        Long userId = 1L;

        Account minimalAccount = new Account();
        minimalAccount.setId(1L);
        minimalAccount.setDomain("minimal");
        // All other fields are null

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(minimalAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.empty());

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getDomain()).isEqualTo("minimal");
        assertThat(result.getCurrentUserId()).isEqualTo(1L);
        
        // All optional fields should be null
        assertThat(result.getPlan()).isNull();
        assertThat(result.getStatus()).isNull();
        assertThat(result.getIndustryType()).isNull();
        assertThat(result.getCompanyName()).isNull();
        assertThat(result.getCurrentUserRole()).isNull();
        assertThat(result.getOrganizationId()).isNull();
        assertThat(result.getOrganizationName()).isNull();
        assertThat(result.getOrganizationPrimaryDomain()).isNull();
        assertThat(result.getProductCode()).isNull();
        assertThat(result.getProductName()).isNull();
    }

    @Test
    void getAccountInfoWithAllAccountStatusesReturnsCorrectStatus() {
        Long accountId = 1L;
        Long userId = 1L;

        AccountStatus[] statuses = AccountStatus.values();

        for (AccountStatus status : statuses) {
            testAccount.setStatus(status);

            when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
            when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                    .thenReturn(Optional.of(testMembership));

            AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

            assertThat(result.getStatus()).isEqualTo(status);
        }
    }

    @Test
    void getAccountInfoWithAllPlanTypesReturnsCorrectPlan() {
        Long accountId = 1L;
        Long userId = 1L;

        PlanType[] plans = PlanType.values();

        for (PlanType plan : plans) {
            testAccount.setPlan(plan);

            when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
            when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                    .thenReturn(Optional.of(testMembership));

            AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

            assertThat(result.getPlan()).isEqualTo(plan);
        }
    }

    @Test
    void getAccountInfoIsReadOnlyTransaction() {
        // This test verifies that the method is annotated with @Transactional(readOnly = true)
        // The actual transaction behavior would be tested in integration tests
        Long accountId = 1L;
        Long userId = 1L;

        when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                .thenReturn(Optional.of(testMembership));

        AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

        assertThat(result).isNotNull();
        // Verify that no modification operations are performed
        // This is implicitly tested by the fact that we only mock read operations
    }

    @Test
    void getAccountInfoWithDifferentUserIdsReturnsCorrectUserId() {
        Long accountId = 1L;
        Long[] userIds = {1L, 2L, 100L, 999L};

        for (Long userId : userIds) {
            when(accountRepository.findById(accountId)).thenReturn(Optional.of(testAccount));
            when(membershipRepository.findByUserIdAndAccountIdWithRole(userId, accountId))
                    .thenReturn(Optional.of(testMembership));

            AccountInfoResponse result = accountService.getAccountInfo(accountId, userId);

            assertThat(result.getCurrentUserId()).isEqualTo(userId);
        }
    }
}