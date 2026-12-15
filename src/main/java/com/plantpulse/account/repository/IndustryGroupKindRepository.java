package com.plantpulse.account.repository;

import com.plantpulse.account.model.IndustryGroupKind;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IndustryGroupKindRepository extends JpaRepository<IndustryGroupKind, Long> {
    List<IndustryGroupKind> findByIndustryTypeAndActiveTrueOrderBySortOrderAsc(String industryType);
}
