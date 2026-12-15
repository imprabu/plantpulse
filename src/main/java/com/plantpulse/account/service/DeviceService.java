package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateDeviceRequest;
import com.plantpulse.account.dto.DeviceIoMappingDto;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.model.DeviceStatus;

import java.util.List;

public interface DeviceService {
    DeviceResponse create(Long accountId, Long userId, Long groupId, CreateDeviceRequest request);

    List<DeviceResponse> list(Long accountId, Long userId, Long groupId, String groupCode, boolean includeArchived);

    List<DeviceResponse> listAllForAccount(Long accountId, Long groupId, String groupCode, String deviceType,
                                           boolean includeArchived);

    PageResponse<DeviceResponse> page(Long accountId, Long userId, DeviceStatus status, Long groupId, String groupCode,
                                      String deviceType, String q, int page, int size, String sort);

    DeviceResponse getById(Long accountId, Long deviceId);

    DeviceResponse getByCode(Long accountId, String deviceCode);

    DeviceResponse update(Long accountId, Long userId, Long deviceId, UpdateDeviceRequest request);

    DeviceResponse archive(Long accountId, Long userId, Long deviceId);

    DeviceResponse restore(Long accountId, Long userId, Long deviceId);

    List<DeviceIoMappingDto> getIoMappings(Long accountId, Long deviceId);

    List<DeviceIoMappingDto> getIoMappingsByDeviceCode(Long accountId, String deviceCode);

    List<DeviceIoMappingDto> replaceIoMappings(Long accountId, Long userId, Long deviceId, List<DeviceIoMappingDto> mappings);

    List<DeviceIoMappingDto> getTypeTemplates(String deviceType);
}
