package com.plantpulse.account.repository;

import com.plantpulse.account.model.Privilege;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface PrivilegeRepository extends JpaRepository<Privilege, Long> {
    Optional<Privilege> findByCode(String code);

    List<Privilege> findAllByOrderByCategoryAscCodeAsc();

    List<Privilege> findByCodeIn(Collection<String> codes);
}



