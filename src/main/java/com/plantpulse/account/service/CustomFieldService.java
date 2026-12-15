package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateCustomFieldRequest;
import com.plantpulse.account.dto.CustomFieldDefResponse;
import com.plantpulse.account.dto.UpdateCustomFieldRequest;

import java.util.List;
import java.util.Map;

public interface CustomFieldService {
    List<CustomFieldDefResponse> list(Long accountId, String entityType);
    CustomFieldDefResponse create(Long accountId, String entityType, CreateCustomFieldRequest request);
    CustomFieldDefResponse update(Long accountId, Long id, UpdateCustomFieldRequest request);
    void deactivate(Long accountId, Long id);
    Map<String, Object> valuesForDevice(Long accountId, Long deviceId);
    void saveValues(Long accountId, Long deviceId, Map<String, Object> customFields);
}
