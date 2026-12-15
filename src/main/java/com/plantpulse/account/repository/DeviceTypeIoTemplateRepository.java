package com.plantpulse.account.repository;

import com.plantpulse.account.model.DeviceTypeIoTemplate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DeviceTypeIoTemplateRepository extends JpaRepository<DeviceTypeIoTemplate, Long> {
    List<DeviceTypeIoTemplate> findByDeviceTypeOrderBySortOrderAsc(String deviceType);
}
