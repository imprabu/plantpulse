package com.plantpulse.account.repository;

import com.plantpulse.account.model.DeviceIoMapping;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DeviceIoMappingRepository extends JpaRepository<DeviceIoMapping, Long> {
    List<DeviceIoMapping> findByDeviceIdOrderBySortOrderAsc(Long deviceId);

    void deleteByDeviceId(Long deviceId);

    @Query("SELECT DISTINCT m.internalKey FROM DeviceIoMapping m WHERE m.device.account.id = :accountId AND m.enabled = true")
    List<String> findEnabledInternalKeysByAccountId(@Param("accountId") Long accountId);
}
