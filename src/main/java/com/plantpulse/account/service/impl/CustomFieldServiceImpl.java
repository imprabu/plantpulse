package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.CreateCustomFieldRequest;
import com.plantpulse.account.dto.CustomFieldDefResponse;
import com.plantpulse.account.dto.UpdateCustomFieldRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.CustomFieldDef;
import com.plantpulse.account.model.CustomFieldValue;
import com.plantpulse.account.repository.CustomFieldDefRepository;
import com.plantpulse.account.repository.CustomFieldValueRepository;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.service.CustomFieldService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CustomFieldServiceImpl implements CustomFieldService {

    public static final String ENTITY_DEVICE = "DEVICE";
    private static final int MAX_PER_TYPE = 10;

    private final CustomFieldDefRepository defRepository;
    private final CustomFieldValueRepository valueRepository;
    private final DeviceRepository deviceRepository;

    public CustomFieldServiceImpl(CustomFieldDefRepository defRepository,
                                  CustomFieldValueRepository valueRepository,
                                  DeviceRepository deviceRepository) {
        this.defRepository = defRepository;
        this.valueRepository = valueRepository;
        this.deviceRepository = deviceRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CustomFieldDefResponse> list(Long accountId, String entityType) {
        String type = normalizeEntityType(entityType);
        return defRepository.findByAccountIdAndEntityTypeOrderBySortOrderAsc(accountId, type).stream()
                .map(this::toResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional
    public CustomFieldDefResponse create(Long accountId, String entityType, CreateCustomFieldRequest request) {
        String type = normalizeEntityType(entityType);
        String dataType = request.getDataType().trim().toUpperCase(Locale.ROOT);
        long count = defRepository.countByAccountIdAndEntityTypeAndDataTypeAndActiveTrue(accountId, type, dataType);
        if (count >= MAX_PER_TYPE) {
            throw new ApiException("error.device.custom_field.limit", dataType);
        }
        String key = request.getKey().trim();
        if (defRepository.existsByAccountIdAndEntityTypeAndKey(accountId, type, key)) {
            throw new ApiException("error.device.custom_field.duplicate", key);
        }
        CustomFieldDef def = new CustomFieldDef();
        def.setAccountId(accountId);
        def.setEntityType(type);
        def.setKey(key);
        def.setLabel(request.getLabel().trim());
        def.setDataType(dataType);
        def.setRequired(Boolean.TRUE.equals(request.getRequired()));
        def.setSortOrder((int) count);
        def.setActive(true);
        return toResponse(defRepository.save(def));
    }

    @Override
    @Transactional
    public CustomFieldDefResponse update(Long accountId, Long id, UpdateCustomFieldRequest request) {
        CustomFieldDef def = defRepository.findByIdAndAccountId(id, accountId)
                .orElseThrow(() -> new ApiException("error.device.custom_field.notfound"));
        if (request.getLabel() != null && !request.getLabel().isBlank()) {
            def.setLabel(request.getLabel().trim());
        }
        if (request.getSortOrder() != null) {
            def.setSortOrder(request.getSortOrder());
        }
        if (request.getRequired() != null) {
            def.setRequired(request.getRequired());
        }
        if (request.getActive() != null) {
            def.setActive(request.getActive());
        }
        return toResponse(defRepository.save(def));
    }

    @Override
    @Transactional
    public void deactivate(Long accountId, Long id) {
        CustomFieldDef def = defRepository.findByIdAndAccountId(id, accountId)
                .orElseThrow(() -> new ApiException("error.device.custom_field.notfound"));
        def.setActive(false);
        defRepository.save(def);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> valuesForDevice(Long accountId, Long deviceId) {
        deviceRepository.findByIdAndAccountId(deviceId, accountId)
                .orElseThrow(() -> new ApiException("error.device.notfound"));
        Map<Long, CustomFieldDef> defs = defRepository
                .findByAccountIdAndEntityTypeAndActiveTrueOrderBySortOrderAsc(accountId, ENTITY_DEVICE)
                .stream().collect(Collectors.toMap(CustomFieldDef::getId, d -> d));
        Map<String, Object> out = new HashMap<>();
        for (CustomFieldValue v : valueRepository.findByEntityId(deviceId)) {
            CustomFieldDef def = defs.get(v.getFieldDefId());
            if (def == null) continue;
            if ("NUMBER".equals(def.getDataType())) {
                out.put(def.getKey(), v.getNumberValue());
            } else {
                out.put(def.getKey(), v.getTextValue());
            }
        }
        return out;
    }

    @Override
    @Transactional
    public void saveValues(Long accountId, Long deviceId, Map<String, Object> customFields) {
        if (customFields == null) return;
        deviceRepository.findByIdAndAccountId(deviceId, accountId)
                .orElseThrow(() -> new ApiException("error.device.notfound"));
        Map<String, CustomFieldDef> defs = defRepository
                .findByAccountIdAndEntityTypeAndActiveTrueOrderBySortOrderAsc(accountId, ENTITY_DEVICE)
                .stream().collect(Collectors.toMap(CustomFieldDef::getKey, d -> d));
        for (Map.Entry<String, Object> e : customFields.entrySet()) {
            CustomFieldDef def = defs.get(e.getKey());
            if (def == null) continue;
            CustomFieldValue value = valueRepository.findByEntityIdAndFieldDefId(deviceId, def.getId())
                    .orElseGet(() -> {
                        CustomFieldValue v = new CustomFieldValue();
                        v.setEntityId(deviceId);
                        v.setFieldDefId(def.getId());
                        return v;
                    });
            if ("NUMBER".equals(def.getDataType())) {
                value.setTextValue(null);
                if (e.getValue() == null || String.valueOf(e.getValue()).isBlank()) {
                    value.setNumberValue(null);
                } else {
                    value.setNumberValue(new BigDecimal(String.valueOf(e.getValue())));
                }
            } else {
                value.setNumberValue(null);
                value.setTextValue(e.getValue() == null ? null : String.valueOf(e.getValue()));
            }
            valueRepository.save(value);
        }
    }

    private static String normalizeEntityType(String entityType) {
        if (entityType == null || entityType.isBlank()) {
            return ENTITY_DEVICE;
        }
        return entityType.trim().toUpperCase(Locale.ROOT);
    }

    private CustomFieldDefResponse toResponse(CustomFieldDef def) {
        return CustomFieldDefResponse.builder()
                .id(def.getId())
                .entityType(def.getEntityType())
                .key(def.getKey())
                .label(def.getLabel())
                .dataType(def.getDataType())
                .sortOrder(def.getSortOrder())
                .required(def.isRequired())
                .active(def.isActive())
                .build();
    }
}
