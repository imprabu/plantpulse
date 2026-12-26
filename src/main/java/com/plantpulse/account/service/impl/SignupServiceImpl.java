package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.SignupRequest;
import com.plantpulse.account.exception.AccountCreationException;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.model.Membership;
import com.plantpulse.account.model.Organization;
import com.plantpulse.account.model.OrganizationStatus;
import com.plantpulse.account.model.Product;
import com.plantpulse.account.model.User;
import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.model.MembershipStatus;
import com.plantpulse.account.model.GroupScopeMode;
import com.plantpulse.account.model.PlanType;
import com.plantpulse.account.model.RoleEntity;
import com.plantpulse.account.model.UserStatus;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.OrganizationRepository;
import com.plantpulse.account.repository.ProductRepository;
import com.plantpulse.account.repository.RoleRepository;
import com.plantpulse.account.repository.UserRepository;
import com.plantpulse.account.bundle.BundleDefinition;
import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.service.CacheService;
import com.plantpulse.account.service.SignupService;
import com.plantpulse.account.service.cache.IProductCacheService;
import com.plantpulse.account.util.LoggingUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.dao.DataAccessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class SignupServiceImpl implements SignupService {

    private static final Logger logger = LoggerFactory.getLogger(SignupServiceImpl.class);

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private OrganizationRepository organizationRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private MembershipRepository membershipRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private com.plantpulse.account.service.RoleService roleService;

    @Autowired
    private CacheService cacheService;

    @Autowired
    private IProductCacheService productCacheService;

    @Autowired
    private com.plantpulse.account.service.ActivationTokenService activationTokenService;

    @Autowired
    private com.plantpulse.account.service.NotificationService notificationService;

    @Autowired
    private BundleRegistry bundleRegistry;

    @Autowired
    private com.plantpulse.account.bundle.BundleSeedService bundleSeedService;

    @Autowired
    private com.plantpulse.account.client.TelemetryIngestClient telemetryIngestClient;

    @Value("${signup.common.email.providers:gmail.com,yahoo.com,outlook.com,yandex.com,rediff.com,zoho.com}")
    private String commonEmailProvidersConfig;

    private final Random random = new Random();
    private Set<String> commonEmailProviders;

    /**
     * Initialize common email providers set from configuration
     */
    private Set<String> getCommonEmailProviders() {
        if (commonEmailProviders == null) {
            List<String> providers = Arrays.asList(commonEmailProvidersConfig.split(","));
            commonEmailProviders = providers.stream()
                .map(String::trim)
                .map(String::toLowerCase)
                .collect(Collectors.toSet());
            logger.debug("Common email providers configured: {}", commonEmailProviders);
        }
        return commonEmailProviders;
    }

    /**
     * Extract domain from email address
     */
    private String extractEmailDomain(String emailAddress) {
        if (emailAddress == null || !emailAddress.contains("@")) {
            return null;
        }
        return emailAddress.substring(emailAddress.indexOf("@") + 1).toLowerCase().trim();
    }

    /**
     * Check if email domain is a common email provider
     */
    private boolean isCommonEmailProvider(String emailAddress) {
        String emailDomain = extractEmailDomain(emailAddress);
        if (emailDomain == null) {
            return false;
        }
        return getCommonEmailProviders().contains(emailDomain);
    }

    @Override
    @Transactional
    public String signup(SignupRequest request) {
        try {
            // Determine domain based on email provider
            String domain;
            String emailDomain = extractEmailDomain(request.getEmailAddress());
            boolean isCommonProvider = isCommonEmailProvider(request.getEmailAddress());
            
            if (isCommonProvider) {
                // For common email providers (gmail, yahoo, etc.), use company name
                domain = request.getCompanyName().trim().toLowerCase().replaceAll("\\s+", "");
                logger.debug("Using company name for domain (common email provider detected: {}): {}", 
                    emailDomain, domain);
            } else {
                // For custom email domains, use company name as well (existing behavior)
                // Could be changed to use email domain if needed: domain = emailDomain;
                domain = request.getCompanyName().trim().toLowerCase().replaceAll("\\s+", "");
                logger.debug("Using company name for domain (custom email domain: {}): {}", 
                    emailDomain, domain);
            }
            
            String base = domain;
            for (int i = 0; i < 5 && accountRepository
                    .findByDomainAndStatus(domain, AccountStatus.ACTIVE)
                    .isPresent(); i++) {
                domain = base + random.nextInt(10_000);
            }
            if (accountRepository.findByDomainAndStatus(domain, AccountStatus.ACTIVE).isPresent()) {
                throw new ApiException("Unable to generate unique domain after 5 retries");
            }
            // Look up product from database using productCode from request
            Product product = productCacheService.findByCode(request.getProductCode())
                .orElseThrow(() -> {
                    logger.error("Product not found during signup: {}", request.getProductCode());
                    return new ApiException("error.product.notfound", request.getProductCode());
                });
            
            // Verify product is active (handle null as inactive)
            if (product.getActive() == null || !product.getActive()) {
                logger.error("Product is not active during signup: {}", request.getProductCode());
                throw new ApiException("error.product.inactive", request.getProductCode());
            }

            // Create organization for this signup
            Organization org = new Organization();
            org.setName(request.getCompanyName());
            org.setPrimaryDomain(domain);
            org.setStatus(OrganizationStatus.ACTIVE);
            organizationRepository.save(org);

            BundleDefinition bundle = bundleRegistry.find(request.getBundleType())
                    .orElseThrow(() -> new ApiException("error.bundle.unknown",
                            String.valueOf(request.getBundleType())));

            Account account = new Account();
            account.setOrganization(org);
            account.setProduct(product);
            account.setDomain(domain);
            account.setPlan(PlanType.TRIAL);
            account.setStatus(AccountStatus.ACTIVE);
            account.setIndustryType(request.getIndustryType());
            account.setCompanyName(request.getCompanyName());
            account.setRegion(request.getRegion());
            account.setBundleType(bundle.code());
            account.setBundleVersion(bundle.version());
            accountRepository.save(account);
            bundleSeedService.seedAccount(account.getId(), bundle);

            User user = new User();
            user.setAccount(account);
            user.setUserName(request.getFirstName() + request.getLastName());
            user.setEmailAddress(request.getEmailAddress());
            user.setFirstName(request.getFirstName());
            user.setLastName(request.getLastName());
            user.setCompanyName(request.getCompanyName());
            // Initial status must be INSERTED; activation will set ACTIVE
            user.setStatus(UserStatus.INSERTED);
            userRepository.save(user);

            // Initialize PlantPulse default roles (ACCOUNT_ADMIN, ADMIN, USER); creator is ACCOUNT_ADMIN
            logger.debug("🔄 [SIGNUP] Initializing default roles for account: {}", account.getId());
            RoleEntity accountAdminRole = roleService.initializeDefaultRolesForAccount(account.getId());
            logger.debug("✅ [SIGNUP] Default roles initialized. Account Admin role ID: {}", accountAdminRole.getId());

            logger.debug("🔄 [SIGNUP] Creating ACCOUNT_ADMIN membership for user: {}, account: {}, role: {}",
                user.getId(), account.getId(), accountAdminRole.getId());
            Membership membership = new Membership();
            membership.setAccount(account);
            membership.setUser(user);
            membership.setRole(accountAdminRole);
            membership.setGroupScopeMode(GroupScopeMode.ALL_GROUPS);
            membership.setStatus(MembershipStatus.ACTIVE);
            membershipRepository.save(membership);
            logger.debug("✅ [SIGNUP] ACCOUNT_ADMIN membership created. Membership ID: {}", membership.getId());

            telemetryIngestClient.provisionAccount(account);
            
            // Generate activation token and send welcome email with activation link
            try {
                LoggingUtils.logBusinessOperation(logger, "GENERATE_ACTIVATION_TOKEN", "STARTED", 
                    "emailAddress", request.getEmailAddress(), "accountId", account.getId());
                
                com.plantpulse.account.model.ActivationToken activationToken = activationTokenService.generateToken(
                    request.getEmailAddress(), 
                    account.getId()
                );
                
                LoggingUtils.logBusinessOperation(logger, "GENERATE_ACTIVATION_TOKEN", "COMPLETED", 
                    "emailAddress", request.getEmailAddress(), "tokenId", activationToken.getId());
                
                // Send signup welcome email with activation link
                LoggingUtils.logBusinessOperation(logger, "SEND_SIGNUP_EMAIL", "STARTED", 
                    "emailAddress", request.getEmailAddress());
                
                notificationService.sendSignupEmail(
                    request.getEmailAddress(),
                    request.getFirstName(),
                    request.getLastName(),
                    activationToken.getToken(),
                    domain
                );
                
                LoggingUtils.logBusinessOperation(logger, "SEND_SIGNUP_EMAIL", "COMPLETED", 
                    "emailAddress", request.getEmailAddress());
            } catch (Exception e) {
                // Log error but don't fail signup if email/token generation fails
                LoggingUtils.logBusinessOperation(logger, "SEND_SIGNUP_EMAIL", "FAILED", 
                    "emailAddress", request.getEmailAddress(), 
                    "error", e.getMessage());
                logger.error("Failed to generate activation token or send signup email to: {}", 
                    request.getEmailAddress(), e);
            }
            
            return domain;
        } catch (com.plantpulse.account.exception.TelemetryAccountProvisionException ex) {
            logger.error("Telemetry ingest account provision failed during signup: {}", ex.getMessage(), ex);
            throw ex;
        } catch (DataAccessException ex) {
            logger.error("Data access error during signup: {}", ex.getMessage(), ex);
            throw new AccountCreationException();
        } catch (Exception ex) {
            // Catch any other exceptions (IllegalArgumentException, etc.) and wrap them
            logger.error("Unexpected error during signup: {}", ex.getMessage(), ex);
            throw new AccountCreationException();
        }
    }
}
