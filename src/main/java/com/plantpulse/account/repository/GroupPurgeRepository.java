package com.plantpulse.account.repository;

import com.plantpulse.account.model.GroupPurge;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.OffsetDateTime;
import java.util.List;

public interface GroupPurgeRepository extends JpaRepository<GroupPurge, Long> {
    List<GroupPurge> findByAccountIdAndPurgedAtAfterOrderByPurgedAtAsc(Long accountId, OffsetDateTime since);
}
