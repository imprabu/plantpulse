package com.plantpulse.account.repository;

import com.plantpulse.account.model.CustomFieldValue;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CustomFieldValueRepository extends JpaRepository<CustomFieldValue, Long> {
    List<CustomFieldValue> findByEntityId(Long entityId);
    Optional<CustomFieldValue> findByEntityIdAndFieldDefId(Long entityId, Long fieldDefId);
    void deleteByFieldDefId(Long fieldDefId);
}
