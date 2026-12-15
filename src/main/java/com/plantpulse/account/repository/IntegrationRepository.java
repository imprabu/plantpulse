package com.plantpulse.account.repository;

import com.plantpulse.account.model.Integration;
import com.plantpulse.account.model.IntegrationLifecycle;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IntegrationRepository extends JpaRepository<Integration, Long> {
    Optional<Integration> findByIdAndAccountId(Long id, Long accountId);

    List<Integration> findByAccountIdAndLifecycleOrderByNameAsc(Long accountId, IntegrationLifecycle lifecycle);

    List<Integration> findByAccountIdOrderByNameAsc(Long accountId);
}
