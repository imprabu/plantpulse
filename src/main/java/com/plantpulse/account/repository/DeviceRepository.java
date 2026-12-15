package com.plantpulse.account.repository;

import com.plantpulse.account.model.Device;
import com.plantpulse.account.model.DeviceStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DeviceRepository extends JpaRepository<Device, Long>, JpaSpecificationExecutor<Device> {
    List<Device> findByGroupId(Long groupId);

    long countByGroupIdAndArchivedWithGroupTrue(Long groupId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Device d SET d.status = com.plantpulse.account.model.DeviceStatus.ARCHIVED, "
            + "d.archivedAt = :now, d.archivedWithGroup = true, d.updatedAt = :now "
            + "WHERE d.group.id = :groupId AND d.status = com.plantpulse.account.model.DeviceStatus.ACTIVE")
    int archiveActiveByGroup(@Param("groupId") Long groupId, @Param("now") OffsetDateTime now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Device d SET d.status = com.plantpulse.account.model.DeviceStatus.ACTIVE, "
            + "d.archivedAt = null, d.archivedWithGroup = false, d.updatedAt = :now "
            + "WHERE d.group.id = :groupId AND d.archivedWithGroup = true")
    int restoreArchivedWithGroup(@Param("groupId") Long groupId, @Param("now") OffsetDateTime now);

    /** Rows of {@code [groupId, activeDeviceCount]}; groups without active devices are absent. */
    @Query("SELECT d.group.id, COUNT(d) FROM Device d WHERE d.group.id IN :groupIds "
            + "AND d.status = com.plantpulse.account.model.DeviceStatus.ACTIVE GROUP BY d.group.id")
    List<Object[]> countActiveByGroupIds(@Param("groupIds") Collection<Long> groupIds);

    Optional<Device> findByIdAndAccountId(Long id, Long accountId);

    List<Device> findByAccountIdAndIdIn(Long accountId, Collection<Long> ids);

    List<Device> findByAccountIdAndDeviceCode(Long accountId, String deviceCode);

    boolean existsByGroupIdAndDeviceCode(Long groupId, String deviceCode);

    boolean existsByGroupIdAndDeviceCodeAndStatus(Long groupId, String deviceCode, DeviceStatus status);

    List<Device> findByAccountIdAndStatusOrderByDeviceCodeAsc(Long accountId, DeviceStatus status);

    List<Device> findByAccountIdOrderByDeviceCodeAsc(Long accountId);

    List<Device> findByAccountIdAndGroupIdAndStatusOrderByDeviceCodeAsc(Long accountId, Long groupId, DeviceStatus status);

    List<Device> findByAccountIdAndGroupIdOrderByDeviceCodeAsc(Long accountId, Long groupId);

    /**
     * Account-scoped lookup by code. Uniqueness is enforced per group+status, so the same code may exist
     * on multiple groups; callers must resolve (prefer ACTIVE, then lowest id).
     */
    @Query("SELECT d FROM Device d JOIN FETCH d.group WHERE d.account.id = :accountId AND d.deviceCode = :deviceCode")
    List<Device> findByAccountIdAndDeviceCodeWithGroup(@Param("accountId") Long accountId,
                                                      @Param("deviceCode") String deviceCode);
}
