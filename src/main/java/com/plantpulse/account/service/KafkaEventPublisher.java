package com.plantpulse.account.service;

import com.plantpulse.account.dto.AccountEventMessage;
import com.plantpulse.account.dto.MembershipEventMessage;
import com.plantpulse.account.dto.UserEventMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/**
 * Publishes domain events to Kafka when enabled.
 * When {@code app.kafka.enabled=false} (default for local/Podman), publishes are no-ops.
 */
@Service
public class KafkaEventPublisher {

    private static final Logger logger = LoggerFactory.getLogger(KafkaEventPublisher.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final boolean enabled;
    private final String accountEventsTopic;
    private final String userEventsTopic;
    private final String userRoleEventsTopic;

    public KafkaEventPublisher(
            @Autowired(required = false) KafkaTemplate<String, Object> kafkaTemplate,
            @Value("${app.kafka.enabled:false}") boolean enabled,
            @Value("${kafka.topic.account-events:account_activities_v1}") String accountEventsTopic,
            @Value("${kafka.topic.user-events:user_activities_v1}") String userEventsTopic,
            @Value("${kafka.topic.user-role-events:user_role_activities_v1}") String userRoleEventsTopic) {
        this.kafkaTemplate = kafkaTemplate;
        this.enabled = enabled && kafkaTemplate != null;
        this.accountEventsTopic = accountEventsTopic;
        this.userEventsTopic = userEventsTopic;
        this.userRoleEventsTopic = userRoleEventsTopic;
        if (!this.enabled) {
            logger.info("Kafka event publishing disabled (app.kafka.enabled=false or no KafkaTemplate)");
        }
    }

    private boolean skip(String eventType) {
        if (!enabled) {
            logger.debug("Kafka disabled — skip publish: {}", eventType);
            return true;
        }
        return false;
    }

    public void publishAccountEvent(String eventType, Long accountId, Map<String, Object> accountData) {
        if (skip(eventType)) {
            return;
        }
        try {
            AccountEventMessage message = AccountEventMessage.builder()
                    .eventType(eventType)
                    .eventId(UUID.randomUUID().toString())
                    .timestamp(OffsetDateTime.now())
                    .accountId(accountId)
                    .data(accountData)
                    .build();

            String key = accountId != null ? accountId.toString() : "unknown";
            CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(accountEventsTopic, key, message);

            future.whenComplete((result, ex) -> {
                if (ex == null) {
                    logger.info("Published account event: type={}, accountId={}", eventType, accountId);
                } else {
                    logger.error("Failed account event: type={}, accountId={}, error={}",
                            eventType, accountId, ex.getMessage(), ex);
                }
            });
        } catch (Exception e) {
            logger.error("Exception publishing account event: type={}, accountId={}, error={}",
                    eventType, accountId, e.getMessage(), e);
        }
    }

    public void publishUserEvent(String eventType, Long userId, Long accountId, Map<String, Object> userData) {
        if (skip(eventType)) {
            return;
        }
        try {
            UserEventMessage message = UserEventMessage.builder()
                    .eventType(eventType)
                    .eventId(UUID.randomUUID().toString())
                    .timestamp(OffsetDateTime.now())
                    .userId(userId)
                    .accountId(accountId)
                    .data(userData)
                    .build();

            String key = userId != null ? userId.toString() : "unknown";
            CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(userEventsTopic, key, message);

            future.whenComplete((result, ex) -> {
                if (ex == null) {
                    logger.info("Published user event: type={}, userId={}", eventType, userId);
                } else {
                    logger.error("Failed user event: type={}, userId={}, error={}",
                            eventType, userId, ex.getMessage(), ex);
                }
            });
        } catch (Exception e) {
            logger.error("Exception publishing user event: type={}, userId={}, error={}",
                    eventType, userId, e.getMessage(), e);
        }
    }

    public void publishMembershipEvent(String eventType, Long userId, Long accountId, Map<String, Object> membershipData) {
        if (skip(eventType)) {
            return;
        }
        try {
            MembershipEventMessage message = MembershipEventMessage.builder()
                    .eventType(eventType)
                    .eventId(UUID.randomUUID().toString())
                    .timestamp(OffsetDateTime.now())
                    .userId(userId)
                    .accountId(accountId)
                    .data(membershipData)
                    .build();

            String key = userId != null ? userId.toString() : "unknown";
            CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(userRoleEventsTopic, key, message);

            future.whenComplete((result, ex) -> {
                if (ex == null) {
                    logger.info("Published membership event: type={}, userId={}", eventType, userId);
                } else {
                    logger.error("Failed membership event: type={}, userId={}, error={}",
                            eventType, userId, ex.getMessage(), ex);
                }
            });
        } catch (Exception e) {
            logger.error("Exception publishing membership event: type={}, userId={}, error={}",
                    eventType, userId, e.getMessage(), e);
        }
    }

    public void publishUserRoleChangeEvent(Long userId, Long accountId, Long oldRoleId, String oldRoleName,
                                          Long newRoleId, String newRoleName, Map<String, Object> additionalData) {
        if (skip("user.role.changed")) {
            return;
        }
        try {
            Map<String, Object> roleChangeData = new HashMap<>();
            if (additionalData != null) {
                roleChangeData.putAll(additionalData);
            }
            roleChangeData.put("oldRoleId", oldRoleId);
            roleChangeData.put("oldRoleName", oldRoleName);
            roleChangeData.put("newRoleId", newRoleId);
            roleChangeData.put("newRoleName", newRoleName);

            MembershipEventMessage message = MembershipEventMessage.builder()
                    .eventType("user.role.changed")
                    .eventId(UUID.randomUUID().toString())
                    .timestamp(OffsetDateTime.now())
                    .userId(userId)
                    .accountId(accountId)
                    .data(roleChangeData)
                    .build();

            String key = userId != null ? userId.toString() : "unknown";
            CompletableFuture<SendResult<String, Object>> future = kafkaTemplate.send(userRoleEventsTopic, key, message);

            future.whenComplete((result, ex) -> {
                if (ex == null) {
                    logger.info("Published role change: userId={}, {} -> {}", userId, oldRoleName, newRoleName);
                } else {
                    logger.error("Failed role change: userId={}, error={}", userId, ex.getMessage(), ex);
                }
            });
        } catch (Exception e) {
            logger.error("Exception publishing role change: userId={}, error={}", userId, e.getMessage(), e);
        }
    }
}
