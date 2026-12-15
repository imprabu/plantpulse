package com.plantpulse.account.repository;

import com.plantpulse.account.model.IntegrationSecret;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IntegrationSecretRepository extends JpaRepository<IntegrationSecret, Long> {
    List<IntegrationSecret> findByIntegrationId(Long integrationId);

    Optional<IntegrationSecret> findByIntegrationIdAndKeyName(Long integrationId, String keyName);
}
