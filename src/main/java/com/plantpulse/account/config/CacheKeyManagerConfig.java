package com.plantpulse.account.config;

import com.plantpulse.account.cache.AccountCacheKeyManager;
import com.plantpulse.account.cache.CacheKeyManager;
import com.plantpulse.account.cache.UserCacheKeyManager;
import com.plantpulse.account.cache.impl.VersionedCacheKeyManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

/**
 * Configuration for CacheKeyManager beans.
 * Provides explicit bean definitions for AccountCacheKeyManager and UserCacheKeyManager
 * to ensure Spring can inject them properly, even though they're implemented by the same class.
 */
@Configuration
public class CacheKeyManagerConfig {

    @Bean
    @Primary
    public CacheKeyManager cacheKeyManager(VersionedCacheKeyManager versionedCacheKeyManager) {
        return versionedCacheKeyManager;
    }

    @Bean
    public AccountCacheKeyManager accountCacheKeyManager(VersionedCacheKeyManager versionedCacheKeyManager) {
        return versionedCacheKeyManager;
    }

    @Bean
    public UserCacheKeyManager userCacheKeyManager(VersionedCacheKeyManager versionedCacheKeyManager) {
        return versionedCacheKeyManager;
    }
}


