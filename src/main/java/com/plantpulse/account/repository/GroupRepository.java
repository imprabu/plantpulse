package com.plantpulse.account.repository;

import com.plantpulse.account.model.Group;
import com.plantpulse.account.model.GroupStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface GroupRepository extends JpaRepository<Group, Long>, JpaSpecificationExecutor<Group> {
    List<Group> findByStatusAndArchivedAtBefore(GroupStatus status, OffsetDateTime cutoff);
    List<Group> findByAccountIdAndStatusOrderByCodeAsc(Long accountId, GroupStatus status);
    List<Group> findByAccountIdOrderByCodeAsc(Long accountId);
    Optional<Group> findByAccountIdAndCode(Long accountId, String code);
    Optional<Group> findByAccountIdAndCodeAndStatus(Long accountId, String code, GroupStatus status);
    Optional<Group> findByIdAndAccountId(Long id, Long accountId);
    List<Group> findByAccountIdAndIdIn(Long accountId, Collection<Long> ids);
    boolean existsByAccountIdAndCode(Long accountId, String code);
    boolean existsByAccountIdAndCodeAndStatus(Long accountId, String code, GroupStatus status);
}
