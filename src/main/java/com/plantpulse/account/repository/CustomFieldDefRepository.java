package com.plantpulse.account.repository;

import com.plantpulse.account.model.CustomFieldDef;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CustomFieldDefRepository extends JpaRepository<CustomFieldDef, Long> {
    List<CustomFieldDef> findByAccountIdAndEntityTypeAndActiveTrueOrderBySortOrderAsc(Long accountId, String entityType);
    List<CustomFieldDef> findByAccountIdAndEntityTypeOrderBySortOrderAsc(Long accountId, String entityType);
    Optional<CustomFieldDef> findByIdAndAccountId(Long id, Long accountId);
    long countByAccountIdAndEntityTypeAndDataTypeAndActiveTrue(Long accountId, String entityType, String dataType);
    boolean existsByAccountIdAndEntityTypeAndKey(Long accountId, String entityType, String key);
}
