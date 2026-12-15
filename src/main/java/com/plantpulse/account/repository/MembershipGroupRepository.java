package com.plantpulse.account.repository;

import com.plantpulse.account.model.MembershipGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MembershipGroupRepository extends JpaRepository<MembershipGroup, Long> {
    List<MembershipGroup> findByMembershipId(Long membershipId);

    @Query("select ms from MembershipGroup ms join fetch ms.group where ms.membership.id = :membershipId")
    List<MembershipGroup> findByMembershipIdWithGroup(@Param("membershipId") Long membershipId);

    void deleteByMembershipId(Long membershipId);
}
