package com.plantpulse.account.service.impl;

import com.plantpulse.account.cache.CacheKeyManager;
import com.plantpulse.account.dto.DiscoverAccountItem;
import com.plantpulse.account.dto.DiscoverSigninResponse;
import com.plantpulse.account.dto.SigninRequest;
import com.plantpulse.account.dto.SigninResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.model.ClientType;
import com.plantpulse.account.model.Membership;
import com.plantpulse.account.model.MembershipStatus;
import com.plantpulse.account.model.RoleEntity;
import com.plantpulse.account.model.RoleType;
import com.plantpulse.account.model.Session;
import com.plantpulse.account.model.User;
import com.plantpulse.account.model.UserCredential;
import com.plantpulse.account.model.UserStatus;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.RoleRepository;
import com.plantpulse.account.repository.UserCredentialRepository;
import com.plantpulse.account.repository.UserRepository;
import com.plantpulse.account.service.CacheService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.service.SessionService;
import com.plantpulse.account.service.SigninService;
import com.plantpulse.account.util.LoggingUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Optional;

@Service
public class SigninServiceImpl implements SigninService {

    private static final Logger logger = LoggerFactory.getLogger(SigninServiceImpl.class);

    private final UserRepository userRepository;
    private final UserCredentialRepository credentialRepository;
    private final String passwordSecret;
    private final String jwtSecret;
    private final long jwtExpiration;
    private final MembershipRepository membershipRepository;
    private final AccountRepository accountRepository;
    private final RoleRepository roleRepository;
    private final RoleService roleService;
    private final SessionService sessionService;
    private final CacheService cacheService;
    private final CacheKeyManager cacheKeyManager;
    
    @Value("${cache.user.ttl:PT15M}")
    private Duration userCacheTtl;

    @org.springframework.beans.factory.annotation.Autowired
    public SigninServiceImpl(UserRepository userRepository,
                             UserCredentialRepository credentialRepository,
                             @Value("${security.password.secret}") String passwordSecret,
                             @Value("${security.jwt.secret}") String jwtSecret,
                             @Value("${security.jwt.expiration}") long jwtExpiration,
                             MembershipRepository membershipRepository,
                             AccountRepository accountRepository,
                             RoleRepository roleRepository,
                             RoleService roleService,
                             SessionService sessionService,
                             CacheService cacheService,
                             CacheKeyManager cacheKeyManager) {
        this.userRepository = userRepository;
        this.credentialRepository = credentialRepository;
        this.passwordSecret = passwordSecret;
        this.jwtSecret = jwtSecret;
        this.jwtExpiration = jwtExpiration;
        this.membershipRepository = membershipRepository;
        this.accountRepository = accountRepository;
        this.roleRepository = roleRepository;
        this.roleService = roleService;
        this.sessionService = sessionService;
        this.cacheService = cacheService;
        this.cacheKeyManager = cacheKeyManager;
    }

    // Backward-compatible constructor for tests without CacheKeyManager
    public SigninServiceImpl(UserRepository userRepository,
                             UserCredentialRepository credentialRepository,
                             String passwordSecret,
                             String jwtSecret,
                             long jwtExpiration,
                             MembershipRepository membershipRepository,
                             AccountRepository accountRepository,
                             RoleRepository roleRepository,
                             RoleService roleService,
                             SessionService sessionService,
                             CacheService cacheService) {
        this(userRepository, credentialRepository, passwordSecret, jwtSecret, jwtExpiration,
             membershipRepository, accountRepository, roleRepository, roleService, sessionService, cacheService, null);
    }

    @Override
    public SigninResponse signinWithSession(Long accountId, String domain, SigninRequest request, String userAgent, String ipAddress, ClientType clientType) {
        if (request.getContinuationToken() != null && !request.getContinuationToken().isBlank()) {
            return signinWithContinuation(accountId, domain, request, userAgent, ipAddress, clientType);
        }
        if (request.getPassword() == null || request.getPassword().isBlank()) {
            throw new ApiException("error.signin.invalid");
        }
        LoggingUtils.info(logger, "Signin with session attempt emailAddress={} clientType={}", request.getEmailAddress(), clientType);
        User user = loadActiveUser(accountId, request.getEmailAddress());
        verifyPassword(user, request.getPassword());
        return completeSession(accountId, user, userAgent, ipAddress, clientType);
    }

    @Override
    public DiscoverSigninResponse discover(SigninRequest request) {
        if (request.getPassword() == null || request.getPassword().isBlank()) {
            throw new ApiException("error.signin.invalid");
        }
        String email = request.getEmailAddress();
        List<User> users = userRepository.findByEmailAddressIgnoreCase(email);
        List<DiscoverAccountItem> matches = new ArrayList<>();
        List<Long> allowedAccountIds = new ArrayList<>();

        for (User user : users) {
            if (user.getStatus() != UserStatus.ACTIVE || user.getAccount() == null) {
                continue;
            }
            Account account = user.getAccount();
            if (account.getStatus() != AccountStatus.ACTIVE) {
                continue;
            }
            Optional<Membership> membershipOpt = membershipRepository
                .findByUserIdAndAccountIdWithRole(user.getId(), account.getId());
            if (membershipOpt.isEmpty() || membershipOpt.get().getStatus() != MembershipStatus.ACTIVE) {
                continue;
            }
            try {
                verifyPassword(user, request.getPassword());
            } catch (ApiException ex) {
                continue;
            }
            Membership membership = membershipOpt.get();
            String roleCode = membership.getRole() != null ? membership.getRole().getCode() : "USER";
            matches.add(DiscoverAccountItem.builder()
                .accountId(account.getId())
                .companyName(account.getCompanyName())
                .accountDomain(account.getDomain())
                .roleCode(roleCode)
                .build());
            allowedAccountIds.add(account.getId());
        }

        if (matches.isEmpty()) {
            // Generic failure — no email enumeration
            throw new ApiException("error.signin.invalid");
        }

        String token = io.jsonwebtoken.Jwts.builder()
            .subject(email)
            .claim("typ", "signin_continuation")
            .claim("email", email)
            .claim("accountIds", allowedAccountIds)
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + 5 * 60 * 1000L))
            .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
            .compact();

        return DiscoverSigninResponse.builder()
            .emailAddress(email)
            .continuationToken(token)
            .accounts(matches)
            .build();
    }

    @Override
    public SigninResponse signinWithContinuation(Long accountId, String domain, SigninRequest request,
                                                 String userAgent, String ipAddress, ClientType clientType) {
        String token = request.getContinuationToken();
        if (token == null || token.isBlank()) {
            throw new ApiException("error.signin.invalid");
        }
        io.jsonwebtoken.Claims claims;
        try {
            claims = io.jsonwebtoken.Jwts.parser()
                .verifyWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .build()
                .parseSignedClaims(token)
                .getPayload();
        } catch (Exception e) {
            throw new ApiException("error.signin.invalid");
        }
        if (!"signin_continuation".equals(claims.get("typ", String.class))) {
            throw new ApiException("error.signin.invalid");
        }
        String email = claims.get("email", String.class);
        if (email == null || !email.equalsIgnoreCase(request.getEmailAddress())) {
            throw new ApiException("error.signin.invalid");
        }
        @SuppressWarnings("unchecked")
        List<Object> rawIds = claims.get("accountIds", List.class);
        if (rawIds == null || rawIds.stream().map(id -> Long.valueOf(String.valueOf(id))).noneMatch(accountId::equals)) {
            throw new ApiException("error.signin.invalid");
        }
        User user = loadActiveUser(accountId, email);
        return completeSession(accountId, user, userAgent, ipAddress, clientType);
    }

    private User loadActiveUser(Long accountId, String email) {
        String userCacheKey = cacheKeyManager != null
            ? cacheKeyManager.getUserAccountKey(accountId, email)
            : String.format("user:account:%d:email:%s", accountId, email);
        Optional<User> userOpt = cacheService.get(userCacheKey, () -> {
            return userRepository.findByAccountIdAndEmailAddress(accountId, email);
        }, userCacheTtl, User.class);

        User user = userOpt.orElseThrow(() -> {
            LoggingUtils.warn(logger, "User not found emailAddress={}", email);
            return new ApiException("error.user.notfound");
        });
        if (user.getStatus() != UserStatus.ACTIVE) {
            LoggingUtils.warn(logger, "User is not active emailAddress={} status={}", email, user.getStatus());
            throw new ApiException("error.user.inactive");
        }
        return user;
    }

    private void verifyPassword(User user, String password) {
        String credentialCacheKey = cacheKeyManager != null
            ? cacheKeyManager.getUserCredentialKey(user.getId())
            : String.format("user:credential:%d", user.getId());
        Optional<UserCredential> credentialOpt = cacheService.get(credentialCacheKey, () -> {
            return credentialRepository.findByUser(user);
        }, userCacheTtl, UserCredential.class);

        UserCredential credential = credentialOpt.orElseThrow(() -> {
            LoggingUtils.warn(logger, "Credential missing for userId={}", user.getId());
            return new ApiException("error.signin.invalid");
        });

        String encrypted = encrypt(password);
        if (!encrypted.equals(credential.getPasswordHash())) {
            LoggingUtils.warn(logger, "Invalid password for userId={}", user.getId());
            throw new ApiException("error.signin.invalid");
        }
    }

    private SigninResponse completeSession(Long accountId, User user, String userAgent, String ipAddress, ClientType clientType) {
        Optional<Membership> membershipOpt = membershipRepository
            .findByUserIdAndAccountIdWithRole(user.getId(), accountId);
        if (membershipOpt.isEmpty()) {
            LoggingUtils.warn(logger, "No membership for userId={} accountId={}", user.getId(), accountId);
            throw new ApiException("error.signin.invalid");
        }
        if (membershipOpt.get().getStatus() != MembershipStatus.ACTIVE) {
            LoggingUtils.warn(logger, "Inactive membership for userId={} accountId={} status={}", user.getId(), accountId, membershipOpt.get().getStatus());
            throw new ApiException("error.signin.invalid");
        }

        LoggingUtils.info(logger, "Signin successful userId={} accountId={}", user.getId(), accountId);
        sessionService.invalidateSessionsByUserAccountAndClientType(user.getId(), accountId, clientType);

        Account account = accountRepository.findByIdWithRelations(accountId)
            .orElseThrow(() -> new ApiException("error.account.notfound"));

        Membership membership = membershipOpt.get();

        RoleEntity role = null;
        if (membership.getRole() != null) {
            try {
                RoleEntity membershipRole = membership.getRole();
                if (membershipRole.getId() != null) {
                    Optional<RoleEntity> validRole = roleRepository.findById(membershipRole.getId());
                    if (validRole.isPresent() && validRole.get().getAccount() != null
                        && validRole.get().getAccount().getId().equals(accountId)) {
                        role = validRole.get();
                    }
                }
            } catch (Exception e) {
                LoggingUtils.warn(logger, "Error validating membership role, using default USER role: {}", e.getMessage());
            }
        }
        if (role == null) {
            role = roleRepository.findByAccountIdAndCodeAndRoleType(accountId, "USER", RoleType.SYSTEM)
                .orElseGet(() -> {
                    roleService.initializeDefaultRolesForAccount(accountId);
                    return roleRepository.findByAccountIdAndCodeAndRoleType(accountId, "USER", RoleType.SYSTEM)
                        .orElseThrow(() -> new ApiException("error.role.notfound"));
                });
        }

        Session session = sessionService.createSession(user, account, role, "", userAgent, ipAddress, clientType);

        Long orgId = account.getOrganization() != null ? account.getOrganization().getId() : null;
        String productCode = account.getProduct() != null ? account.getProduct().getCode() : null;
        String roleName = role.getCode();
        String jwtToken = io.jsonwebtoken.Jwts.builder()
            .subject(user.getEmailAddress())
            .claim("accountId", accountId)
            .claim("userId", user.getId())
            .claim("role", roleName)
            .claim("orgId", orgId)
            .claim("productCode", productCode)
            .claim("sessionId", session.getSessionId())
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + jwtExpiration))
            .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
            .compact();

        sessionService.updateSessionToken(session.getSessionId(), jwtToken);
        return new SigninResponse(jwtToken, session.getSessionId());
    }

    private String encrypt(String plainText) {
        try {
            // Align with ActivationServiceImpl: use first 16 bytes for AES key
            byte[] keyBytes = passwordSecret.getBytes(StandardCharsets.UTF_8);
            SecretKeySpec secretKey = new SecretKeySpec(keyBytes, 0, 16, "AES");
            Cipher cipher = Cipher.getInstance("AES");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey);
            byte[] encryptedBytes = cipher.doFinal(plainText.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(encryptedBytes);
        } catch (Exception e) {
            throw new RuntimeException("Error encrypting password", e);
        }
    }
}
