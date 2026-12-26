package com.plantpulse.account.service.impl;

import com.plantpulse.account.bundle.BundleDefinition;
import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.bundle.BundleSeedService;
import com.plantpulse.account.dto.SignupRequest;
import com.plantpulse.account.exception.AccountCreationException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.*;
import com.plantpulse.account.service.ActivationTokenService;
import com.plantpulse.account.service.CacheService;
import com.plantpulse.account.service.NotificationService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.service.cache.IProductCacheService;
import com.plantpulse.account.support.TestRoles;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class SignupServiceImplTest {

    @Mock private AccountRepository accountRepository;
    @Mock private UserRepository userRepository;
    @Mock private MembershipRepository membershipRepository;
    @Mock private OrganizationRepository organizationRepository;
    @Mock private ProductRepository productRepository;
    @Mock private RoleRepository roleRepository;
    @Mock private RoleService roleService;
    @Mock private CacheService cacheService;
    @Mock private IProductCacheService productCacheService;
    @Mock private ActivationTokenService activationTokenService;
    @Mock private NotificationService notificationService;
    @Mock private BundleRegistry bundleRegistry;
    @Mock private BundleSeedService bundleSeedService;
    @Mock private com.plantpulse.account.client.TelemetryIngestClient telemetryIngestClient;

    @InjectMocks
    private SignupServiceImpl signupService;

    private SignupRequest request;
    private Product product;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(signupService, "commonEmailProvidersConfig", "gmail.com,yahoo.com");

        request = new SignupRequest();
        request.setCompanyName("TestCo");
        request.setEmailAddress("test@example.com");
        request.setIndustryType("WaterUtilities");
        request.setFirstName("John");
        request.setLastName("Doe");
        request.setProductCode("PLANTPULSE");
        request.setRegion("IN");
        request.setBundleType("PLANT_MONITORING");

        product = new Product();
        product.setCode("PLANTPULSE");
        product.setName("PlantPulse");
        product.setActive(true);

        when(accountRepository.findByDomainAndStatus(anyString(), eq(AccountStatus.ACTIVE))).thenReturn(Optional.empty());
        when(productCacheService.findByCode("PLANTPULSE")).thenReturn(Optional.of(product));
        when(bundleRegistry.find("PLANT_MONITORING")).thenReturn(Optional.of(
                new BundleDefinition("PLANT_MONITORING", 1, "Plant monitoring", "", "factory", true,
                        Map.of(), List.of(), List.of(), List.of(), Map.of(), Map.of())));
        when(organizationRepository.save(any(Organization.class))).thenAnswer(i -> i.getArgument(0));
        when(accountRepository.save(any(Account.class))).thenAnswer(i -> {
            Account a = i.getArgument(0);
            a.setId(42L);
            return a;
        });
        when(userRepository.save(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(membershipRepository.save(any(Membership.class))).thenAnswer(i -> i.getArgument(0));
        when(roleService.initializeDefaultRolesForAccount(anyLong())).thenReturn(TestRoles.entity(Role.ACCOUNT_ADMIN));
        ActivationToken token = new ActivationToken();
        token.setToken("activation-token");
        when(activationTokenService.generateToken(anyString(), anyLong())).thenReturn(token);
    }

    @Test
    void signupCreatesOrgAccountUserAndAccountAdminMembership() throws Exception {
        String domain = signupService.signup(request);

        assertThat(domain).isEqualTo("testco");

        ArgumentCaptor<Account> account = ArgumentCaptor.forClass(Account.class);
        verify(accountRepository).save(account.capture());
        assertThat(account.getValue().getDomain()).isEqualTo("testco");
        assertThat(account.getValue().getPlan()).isEqualTo(PlanType.TRIAL);
        assertThat(account.getValue().getStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(account.getValue().getIndustryType()).isEqualTo("WaterUtilities");
        assertThat(account.getValue().getRegion()).isEqualTo("IN");
        assertThat(account.getValue().getProduct()).isSameAs(product);

        ArgumentCaptor<User> user = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(user.capture());
        assertThat(user.getValue().getEmailAddress()).isEqualTo("test@example.com");
        assertThat(user.getValue().getStatus()).isEqualTo(UserStatus.INSERTED);

        ArgumentCaptor<Membership> membership = ArgumentCaptor.forClass(Membership.class);
        verify(membershipRepository).save(membership.capture());
        assertThat(membership.getValue().getRole().getCode()).isEqualTo(Role.ACCOUNT_ADMIN.getCode());
        assertThat(membership.getValue().getGroupScopeMode()).isEqualTo(GroupScopeMode.ALL_GROUPS);
        assertThat(membership.getValue().getStatus()).isEqualTo(MembershipStatus.ACTIVE);

        verify(roleService).initializeDefaultRolesForAccount(42L);
        verify(telemetryIngestClient).provisionAccount(account.getValue());
        verify(notificationService).sendSignupEmail("test@example.com", "John", "Doe", "activation-token", "testco");
    }

    @Test
    void ingestProvisionFailureFailsSignup() throws Exception {
        doThrow(new com.plantpulse.account.exception.TelemetryAccountProvisionException())
                .when(telemetryIngestClient).provisionAccount(any(Account.class));

        assertThatThrownBy(() -> signupService.signup(request))
                .isInstanceOf(com.plantpulse.account.exception.TelemetryAccountProvisionException.class);
        verify(notificationService, never()).sendSignupEmail(anyString(), anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void companyNameWhitespaceIsStrippedFromDomain() {
        request.setCompanyName("  Test Co Ltd ");

        assertThat(signupService.signup(request)).isEqualTo("testcoltd");
    }

    @Test
    void existingDomainGetsRandomSuffix() {
        when(accountRepository.findByDomainAndStatus("testco", AccountStatus.ACTIVE))
                .thenReturn(Optional.of(new Account()));

        String domain = signupService.signup(request);

        assertThat(domain).startsWith("testco").isNotEqualTo("testco");
    }

    @Test
    void unknownProductFailsSignup() {
        when(productCacheService.findByCode("PLANTPULSE")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> signupService.signup(request)).isInstanceOf(AccountCreationException.class);
        verify(accountRepository, never()).save(any());
    }

    @Test
    void inactiveProductFailsSignup() {
        product.setActive(false);

        assertThatThrownBy(() -> signupService.signup(request)).isInstanceOf(AccountCreationException.class);
        verify(accountRepository, never()).save(any());
    }

    @Test
    void dataAccessErrorIsWrapped() {
        when(accountRepository.save(any(Account.class))).thenThrow(new DataIntegrityViolationException("dup"));

        assertThatThrownBy(() -> signupService.signup(request)).isInstanceOf(AccountCreationException.class);
    }

    @Test
    void emailFailureDoesNotFailSignup() throws Exception {
        doThrow(new RuntimeException("smtp down")).when(notificationService)
                .sendSignupEmail(anyString(), anyString(), anyString(), anyString(), anyString());

        assertThat(signupService.signup(request)).isEqualTo("testco");
        verify(membershipRepository).save(any(Membership.class));
    }
}
