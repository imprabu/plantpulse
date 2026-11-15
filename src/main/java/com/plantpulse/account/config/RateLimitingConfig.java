package com.plantpulse.account.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.RedisTemplate;

import com.plantpulse.account.service.AccountConfigService;
import com.plantpulse.account.service.RateLimitingService;
import com.plantpulse.account.service.impl.RateLimitingServiceImpl;

@Configuration
public class RateLimitingConfig {

    @Bean
    public RateLimitingService rateLimitingService(RedisTemplate<String, Object> redisTemplate, 
                                                   AccountConfigService accountConfigService) {
        return new RateLimitingServiceImpl(redisTemplate, accountConfigService);
    }
}