package com.plantpulse.account.service.impl;

import com.plantpulse.account.cache.CacheKeyManager;
import com.plantpulse.account.dto.SigninRequest;
import com.plantpulse.account.dto.SigninResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.ClientType;
import com.plantpulse.account.model.RoleEntity;
import com.plantpulse.account.model.RoleType;
import com.plantpulse.account.model.Session;
import com.plantpulse.account.model.User;
import com.plantpulse.account.model.UserCredential;
import com.plantpulse.account.model.UserStatus;
import com.plantpulse.account.model.Role;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.RoleRepository;
import com.plantpulse.account.repository.UserCredentialRepository;
import com.plantpulse.account.repository.UserRepository;
import com.plantpulse.account.service.CacheService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.service.SessionService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Date;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.anyString;
import static org.mockito.ArgumentMatchers.*;

@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class SigninServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserCredentialRepository credentialRepository;

    @Mock
    private MembershipRepository membershipRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private SessionService sessionService;

    @Mock
    private CacheService cacheService;

    @Mock
    private CacheKeyManager cacheKeyManager;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private RoleService roleService;

    private SigninServiceImpl signinService;

    @BeforeEach
    void setUp() {
        signinService = new SigninServiceImpl(
            userRepository,
            credentialRepository,
            "1234567890123456",
            "sampleJwtSecret123sampleJwtSecret123",
            TimeUnit.HOURS.toMillis(24),
            membershipRepository,
            accountRepository,
            roleRepository,
            roleService,
            sessionService,
            cacheService,
            cacheKeyManager
        );

        // Let CacheService delegate to repository fallbacks in tests
        when(cacheService.get(anyString(), any(), any(), any()))
            .thenAnswer(invocation -> {
                @SuppressWarnings("unchecked")
                java.util.function.Supplier<Optional<?>> supplier = (java.util.function.Supplier<Optional<?>>) invocation.getArgument(1);
                Optional<?> result = supplier.get();
                return (Optional) result;
            });
        
        // Mock CacheKeyManager methods to return predictable cache keys
        lenient().when(cacheKeyManager.getUserAccountKey(anyLong(), anyString()))
            .thenAnswer(invocation -> "user:account:" + invocation.getArgument(0) + ":" + invocation.getArgument(1));
        lenient().when(cacheKeyManager.getUserCredentialKey(anyLong()))
            .thenAnswer(invocation -> "user:credential:" + invocation.getArgument(0));
    }

    @Test
    void signinReturnsJwt() {
        SigninRequest request = new SigninRequest();
        request.setEmailAddress("john@example.com");
        request.setPassword("pass");

        Account account = new Account();
        account.setId(1L);
        account.setStatus(com.plantpulse.account.model.AccountStatus.ACTIVE);

        com.plantpulse.account.model.Organization organization = new com.plantpulse.account.model.Organization();
        organization.setId(10L);
        organization.setStatus(com.plantpulse.account.model.OrganizationStatus.ACTIVE);
        account.setOrganization(organization);

        com.plantpulse.account.model.Product product = new com.plantpulse.account.model.Product();
        product.setCode("CHAT");
        account.setProduct(product);

        User user = new User();
        user.setId(2L);
        user.setAccount(account);
        user.setEmailAddress("john@example.com");
        user.setStatus(UserStatus.ACTIVE);

        UserCredential credential = new UserCredential();
        credential.setUser(user);
        credential.setAccount(account);
        credential.setPasswordHash(encrypt("pass"));

        com.plantpulse.account.model.Membership membership = new com.plantpulse.account.model.Membership();
        membership.setUser(user);
        membership.setAccount(account);
        membership.setStatus(com.plantpulse.account.model.MembershipStatus.ACTIVE);
        
        // Create RoleEntity for membership
        RoleEntity adminRole = new RoleEntity();
        adminRole.setId(1L);
        adminRole.setCode("ADMIN");
        adminRole.setAccount(account);
        adminRole.setRoleType(RoleType.SYSTEM);
        membership.setRole(adminRole);

        when(userRepository.findByAccountIdAndEmailAddress(1L, "john@example.com"))
            .thenReturn(Optional.of(user));
        when(credentialRepository.findByUser(user)).thenReturn(Optional.of(credential));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(2L, 1L)).thenReturn(Optional.of(membership));
        when(accountRepository.findByIdWithRelations(1L)).thenReturn(Optional.of(account));
        
        // Mock role repository and service
        RoleEntity memberRole = new RoleEntity();
        memberRole.setId(2L);
        memberRole.setCode("USER");
        memberRole.setAccount(account);
        when(roleRepository.findByAccountIdAndCodeAndRoleType(1L, "USER", RoleType.SYSTEM))
            .thenReturn(Optional.of(memberRole));
        when(roleRepository.findById(1L))
            .thenReturn(Optional.of(adminRole));
        
        // Mock session creation
        Session session = new Session();
        session.setSessionId("test-session-id");
        session.setJwtToken("");
        session.setCreatedAt(OffsetDateTime.now());
        session.setClientType(ClientType.WEB);
        when(sessionService.createSession(any(), any(), any(), anyString(), anyString(), anyString(), any()))
            .thenReturn(session);
        org.mockito.Mockito.doNothing().when(sessionService).invalidateSessionsByUserAccountAndClientType(anyLong(), anyLong(), any());
        org.mockito.Mockito.doNothing().when(sessionService).updateSessionToken(anyString(), anyString());

        SigninResponse response = signinService.signinWithSession(1L, "localhost", request, "test-agent", "127.0.0.1", ClientType.WEB);
        String token = response.getJwtToken();

        Claims claims = Jwts.parser()
            .verifyWith(Keys.hmacShaKeyFor("sampleJwtSecret123sampleJwtSecret123".getBytes(StandardCharsets.UTF_8)))
            .build()
            .parseSignedClaims(token)
            .getPayload();

        assertThat(claims.get("accountId", Long.class)).isEqualTo(1L);
        assertThat(claims.get("userId", Long.class)).isEqualTo(2L);
        long diff = claims.getExpiration().getTime() - claims.getIssuedAt().getTime();
        assertThat(diff).isBetween(TimeUnit.HOURS.toMillis(24) - 1000, TimeUnit.HOURS.toMillis(24) + 1000);
    }

    @Test
    void signinInvalidPasswordThrowsException() {
        SigninRequest request = new SigninRequest();
        request.setEmailAddress("john@example.com");
        request.setPassword("wrong");

        Account account = new Account();
        account.setId(1L);

        User user = new User();
        user.setId(2L);
        user.setAccount(account);
        user.setStatus(UserStatus.ACTIVE);

        UserCredential credential = new UserCredential();
        credential.setUser(user);
        credential.setAccount(account);
        credential.setPasswordHash(encrypt("pass"));

        when(userRepository.findByAccountIdAndEmailAddress(1L, "john@example.com"))
            .thenReturn(Optional.of(user));
        when(credentialRepository.findByUser(user)).thenReturn(Optional.of(credential));

        assertThrows(ApiException.class, () -> signinService.signinWithSession(1L, "localhost", request, "test-agent", "127.0.0.1", ClientType.WEB));
    }

    @Test
    void signinUserNotFoundThrowsException() {
        SigninRequest request = new SigninRequest();
        request.setEmailAddress("missing@example.com");
        request.setPassword("pass");

        when(userRepository.findByAccountIdAndEmailAddress(1L, "missing@example.com"))
            .thenReturn(Optional.empty());

        assertThrows(ApiException.class, () -> signinService.signinWithSession(1L, "localhost", request, "test-agent", "127.0.0.1", ClientType.WEB));
    }

    @Test
    void discoverReturnsContinuationAndAccounts() {
        SigninRequest request = new SigninRequest();
        request.setEmailAddress("john@example.com");
        request.setPassword("pass");

        Account account = new Account();
        account.setId(1L);
        account.setCompanyName("Acme");
        account.setDomain("acme");
        account.setStatus(com.plantpulse.account.model.AccountStatus.ACTIVE);

        User user = new User();
        user.setId(2L);
        user.setAccount(account);
        user.setEmailAddress("john@example.com");
        user.setStatus(UserStatus.ACTIVE);

        UserCredential credential = new UserCredential();
        credential.setUser(user);
        credential.setAccount(account);
        credential.setPasswordHash(encrypt("pass"));

        com.plantpulse.account.model.Membership membership = new com.plantpulse.account.model.Membership();
        membership.setUser(user);
        membership.setAccount(account);
        membership.setStatus(com.plantpulse.account.model.MembershipStatus.ACTIVE);
        RoleEntity adminRole = new RoleEntity();
        adminRole.setCode("ACCOUNT_ADMIN");
        membership.setRole(adminRole);

        when(userRepository.findByEmailAddressIgnoreCase("john@example.com"))
            .thenReturn(java.util.List.of(user));
        when(membershipRepository.findByUserIdAndAccountIdWithRole(2L, 1L))
            .thenReturn(Optional.of(membership));
        when(credentialRepository.findByUser(user)).thenReturn(Optional.of(credential));

        var response = signinService.discover(request);
        assertThat(response.getAccounts()).hasSize(1);
        assertThat(response.getAccounts().get(0).getAccountDomain()).isEqualTo("acme");
        assertThat(response.getContinuationToken()).isNotBlank();
    }

    @Test
    void discoverEmptyMatchesThrowsGenericInvalid() {
        SigninRequest request = new SigninRequest();
        request.setEmailAddress("nobody@example.com");
        request.setPassword("pass");
        when(userRepository.findByEmailAddressIgnoreCase("nobody@example.com"))
            .thenReturn(java.util.List.of());
        assertThrows(ApiException.class, () -> signinService.discover(request));
    }

    private String encrypt(String value) {
        try {
            byte[] keyBytes = "1234567890123456".getBytes(StandardCharsets.UTF_8);
            SecretKeySpec secretKeySpec = new SecretKeySpec(keyBytes, 0, 16, "AES");
            Cipher cipher = Cipher.getInstance("AES");
            cipher.init(Cipher.ENCRYPT_MODE, secretKeySpec);
            byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(encrypted);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}

