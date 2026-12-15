package com.plantpulse.account.bulk;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BulkJobRepository extends JpaRepository<BulkJob, Long> {
    Optional<BulkJob> findByIdAndAccountId(Long id, Long accountId);
    List<BulkJob> findByAccountIdOrderByCreatedAtDesc(Long accountId, Pageable pageable);
    List<BulkJob> findByAccountIdAndEntityTypeOrderByCreatedAtDesc(Long accountId, String entityType, Pageable pageable);
}
