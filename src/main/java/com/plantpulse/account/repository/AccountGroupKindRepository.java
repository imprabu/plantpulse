package com.plantpulse.account.repository;

import com.plantpulse.account.model.AccountGroupKind;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AccountGroupKindRepository extends JpaRepository<AccountGroupKind, Long> {
    List<AccountGroupKind> findByAccountIdAndActiveTrueOrderByLabelAsc(Long accountId);
    Optional<AccountGroupKind> findByIdAndAccountId(Long id, Long accountId);
    boolean existsByAccountIdAndCode(Long accountId, String code);
}
