package com.plantpulse.account.config;

import com.plantpulse.account.service.AuthorizationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;

/**
 * Drops cached Casbin policies at startup. Liquibase changesets can grant or revoke role privileges,
 * and the Redis cache would otherwise keep serving the old matrix for up to its 24h TTL.
 */
@Configuration
public class PolicyCacheStartupConfig {

    private static final Logger logger = LoggerFactory.getLogger(PolicyCacheStartupConfig.class);

    private final AuthorizationService authorizationService;

    public PolicyCacheStartupConfig(AuthorizationService authorizationService) {
        this.authorizationService = authorizationService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void clearPolicyCache() {
        try {
            authorizationService.reloadPolicies();
        } catch (RuntimeException e) {
            logger.warn("Could not clear Casbin policy cache at startup: {}", e.getMessage());
        }
    }
}
