package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.*;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.*;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.IntegrationSecretCrypto;
import com.plantpulse.account.service.IntegrationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class IntegrationServiceImpl implements IntegrationService {

    private static final String MASK = "****";

    private final IntegrationRepository integrationRepository;
    private final IntegrationSecretRepository integrationSecretRepository;
    private final AccountRepository accountRepository;
    private final GroupRepository groupRepository;
    private final DeviceIoMappingRepository deviceIoMappingRepository;
    private final AuthorizationService authorizationService;
    private final IntegrationSecretCrypto secretCrypto;

    public IntegrationServiceImpl(IntegrationRepository integrationRepository,
                                  IntegrationSecretRepository integrationSecretRepository,
                                  AccountRepository accountRepository,
                                  GroupRepository groupRepository,
                                  DeviceIoMappingRepository deviceIoMappingRepository,
                                  AuthorizationService authorizationService,
                                  IntegrationSecretCrypto secretCrypto) {
        this.integrationRepository = integrationRepository;
        this.integrationSecretRepository = integrationSecretRepository;
        this.accountRepository = accountRepository;
        this.groupRepository = groupRepository;
        this.deviceIoMappingRepository = deviceIoMappingRepository;
        this.authorizationService = authorizationService;
        this.secretCrypto = secretCrypto;
    }

    @Override
    @Transactional
    public IntegrationResponse create(Long accountId, Long userId, CreateIntegrationRequest request) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", String.valueOf(accountId)));

        IntegrationType type = parseType(request.getType());
        IntegrationPushMode pushMode = parsePushMode(request.getPushMode(), type);

        Integration integration = new Integration();
        integration.setAccount(account);
        integration.setName(request.getName().trim());
        integration.setType(type);
        integration.setPushMode(pushMode);
        integration.setIntervalSeconds(request.getIntervalSeconds());
        integration.setConfig(request.getConfig());
        integration.setPushStatus(IntegrationPushStatus.ACTIVE);
        integration.setLifecycle(IntegrationLifecycle.ACTIVE);
        integration.setCreatedByUserId(userId);

        applyBindings(integration, accountId, userId, request.getBindings());
        applyParamMaps(integration, accountId, request.getParamMaps());
        integration = integrationRepository.save(integration);

        if (request.getSecrets() != null && !request.getSecrets().isEmpty()) {
            upsertSecrets(integration, request.getSecrets());
        }
        return toResponse(integration, false);
    }

    @Override
    @Transactional(readOnly = true)
    public List<IntegrationResponse> list(Long accountId, Long userId, boolean includeArchived, boolean includeSecrets) {
        List<Integration> integrations = includeArchived
                ? integrationRepository.findByAccountIdOrderByNameAsc(accountId)
                : integrationRepository.findByAccountIdAndLifecycleOrderByNameAsc(accountId, IntegrationLifecycle.ACTIVE);
        return integrations.stream()
                .filter(i -> canViewBindings(userId, accountId, i))
                .map(i -> toResponse(i, includeSecrets))
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public IntegrationResponse get(Long accountId, Long userId, Long id, boolean includeSecrets) {
        Integration integration = require(accountId, id);
        if (userId != null && !canViewBindings(userId, accountId, integration)) {
            throw new ApiException("error.authorization", "No access to integration sites");
        }
        return toResponse(integration, includeSecrets);
    }

    @Override
    @Transactional
    public IntegrationResponse update(Long accountId, Long userId, Long id, UpdateIntegrationRequest request) {
        Integration integration = require(accountId, id);
        requireManageAccess(userId, accountId, integration);
        if (integration.getLifecycle() == IntegrationLifecycle.ARCHIVED) {
            throw new ApiException("error.integration.archived", id.toString());
        }
        if (request.getName() != null && !request.getName().isBlank()) {
            integration.setName(request.getName().trim());
        }
        if (request.getPushMode() != null && !request.getPushMode().isBlank()) {
            integration.setPushMode(parsePushMode(request.getPushMode(), integration.getType()));
        }
        if (request.getIntervalSeconds() != null) {
            integration.setIntervalSeconds(request.getIntervalSeconds());
        }
        if (request.getConfig() != null) {
            integration.setConfig(request.getConfig());
        }
        if (request.getBindings() != null) {
            integration.getBindings().clear();
            applyBindings(integration, accountId, userId, request.getBindings());
        }
        if (request.getParamMaps() != null) {
            integration.getParamMaps().clear();
            applyParamMaps(integration, accountId, request.getParamMaps());
        }
        return toResponse(integrationRepository.save(integration), false);
    }

    @Override
    @Transactional
    public IntegrationResponse putSecrets(Long accountId, Long userId, Long id, Map<String, String> secrets) {
        Integration integration = require(accountId, id);
        requireManageAccess(userId, accountId, integration);
        if (secrets == null || secrets.isEmpty()) {
            throw new ApiException("error.integration.secrets.empty", "secrets required");
        }
        upsertSecrets(integration, secrets);
        return toResponse(integration, false);
    }

    @Override
    @Transactional
    public IntegrationResponse halt(Long accountId, Long userId, Long id, HaltResumeRequest request) {
        Integration integration = require(accountId, id);
        requireManageAccess(userId, accountId, integration);
        if (integration.getLifecycle() == IntegrationLifecycle.ARCHIVED) {
            throw new ApiException("error.integration.archived", id.toString());
        }
        integration.setPushStatus(IntegrationPushStatus.HALTED);
        integration.setHaltedAt(OffsetDateTime.now());
        integration.setHaltedByUserId(userId);
        if (request != null && request.getReason() != null && !request.getReason().isBlank()) {
            integration.setLastPushStatusSummary("HALTED: " + request.getReason().trim());
        }
        return toResponse(integrationRepository.save(integration), false);
    }

    @Override
    @Transactional
    public IntegrationResponse resume(Long accountId, Long userId, Long id, HaltResumeRequest request) {
        Integration integration = require(accountId, id);
        requireManageAccess(userId, accountId, integration);
        if (integration.getLifecycle() == IntegrationLifecycle.ARCHIVED) {
            throw new ApiException("error.integration.archived", id.toString());
        }
        integration.setPushStatus(IntegrationPushStatus.ACTIVE);
        integration.setResumedAt(OffsetDateTime.now());
        integration.setResumedByUserId(userId);
        if (request != null && request.getReason() != null && !request.getReason().isBlank()) {
            integration.setLastPushStatusSummary("RESUMED: " + request.getReason().trim());
        } else {
            integration.setLastPushStatusSummary(null);
        }
        return toResponse(integrationRepository.save(integration), false);
    }

    @Override
    @Transactional
    public IntegrationResponse archive(Long accountId, Long userId, Long id) {
        Integration integration = require(accountId, id);
        requireManageAccess(userId, accountId, integration);
        integration.setLifecycle(IntegrationLifecycle.ARCHIVED);
        integration.setPushStatus(IntegrationPushStatus.HALTED);
        return toResponse(integrationRepository.save(integration), false);
    }

    private void applyBindings(Integration integration, Long accountId, Long userId,
                               List<IntegrationBindingDto> bindings) {
        if (bindings == null || bindings.isEmpty()) {
            return;
        }
        for (IntegrationBindingDto dto : bindings) {
            String groupCode = dto.getGroupCode().trim();
            Group group = groupRepository.findByAccountIdAndCodeAndStatus(
                            accountId, groupCode, GroupStatus.ACTIVE)
                    .orElseThrow(() -> new ApiException("error.group.notfound", groupCode));
            if (userId != null && !authorizationService.hasGroupAccess(userId, accountId, group.getId().toString(), groupCode)) {
                throw new ApiException("error.authorization", "No access to group " + groupCode);
            }
            IntegrationBinding binding = new IntegrationBinding();
            binding.setIntegration(integration);
            binding.setGroupCode(groupCode);
            binding.setDeviceCode(blankToNull(dto.getDeviceCode()));
            integration.getBindings().add(binding);
        }
    }

    private void applyParamMaps(Integration integration, Long accountId, List<IntegrationParamMapDto> paramMaps) {
        if (paramMaps == null || paramMaps.isEmpty()) {
            return;
        }
        Set<String> knownKeys = new HashSet<>(deviceIoMappingRepository.findEnabledInternalKeysByAccountId(accountId));
        for (IntegrationParamMapDto dto : paramMaps) {
            String source = dto.getSourceParameter().trim();
            if (!knownKeys.isEmpty() && !knownKeys.contains(source)) {
                throw new ApiException("error.integration.param.unknown", source);
            }
            IntegrationParamMap map = new IntegrationParamMap();
            map.setIntegration(integration);
            map.setSourceParameter(source);
            map.setSourceProfileVersion(blankToNull(dto.getSourceProfileVersion()));
            map.setTargetParameter(dto.getTargetParameter().trim());
            map.setTargetUnit(blankToNull(dto.getTargetUnit()));
            map.setFlagDefault(dto.getFlagDefault() == null || dto.getFlagDefault().isBlank() ? "U" : dto.getFlagDefault().trim());
            map.setEnabled(dto.getEnabled() == null || dto.getEnabled());
            integration.getParamMaps().add(map);
        }
    }

    private void upsertSecrets(Integration integration, Map<String, String> secrets) {
        for (Map.Entry<String, String> entry : secrets.entrySet()) {
            if (entry.getKey() == null || entry.getKey().isBlank() || entry.getValue() == null) {
                continue;
            }
            String keyName = entry.getKey().trim();
            IntegrationSecret secret = integrationSecretRepository
                    .findByIntegrationIdAndKeyName(integration.getId(), keyName)
                    .orElseGet(IntegrationSecret::new);
            secret.setIntegration(integration);
            secret.setKeyName(keyName);
            secret.setCiphertext(secretCrypto.encrypt(entry.getValue()));
            secret.setKeyVersion(secret.getKeyVersion() <= 0 ? 1 : secret.getKeyVersion());
            integrationSecretRepository.save(secret);
        }
    }

    private Integration require(Long accountId, Long id) {
        return integrationRepository.findByIdAndAccountId(id, accountId)
                .orElseThrow(() -> new ApiException("error.integration.notfound", id.toString()));
    }

    private void requireManageAccess(Long userId, Long accountId, Integration integration) {
        if (userId != null && !canViewBindings(userId, accountId, integration)) {
            throw new ApiException("error.authorization", "No access to integration sites");
        }
    }

    private boolean canViewBindings(Long userId, Long accountId, Integration integration) {
        if (userId == null) {
            return true;
        }
        List<IntegrationBinding> bindings = integration.getBindings();
        if (bindings == null || bindings.isEmpty()) {
            return true;
        }
        for (IntegrationBinding binding : bindings) {
            if (authorizationService.hasGroupAccess(userId, accountId, null, binding.getGroupCode())) {
                return true;
            }
        }
        return false;
    }

    private IntegrationResponse toResponse(Integration integration, boolean includeSecrets) {
        Map<String, String> secretsView = new LinkedHashMap<>();
        List<IntegrationSecret> secrets = integrationSecretRepository.findByIntegrationId(integration.getId());
        for (IntegrationSecret secret : secrets) {
            if (includeSecrets) {
                secretsView.put(secret.getKeyName(), secretCrypto.decrypt(secret.getCiphertext()));
            } else {
                secretsView.put(secret.getKeyName(), MASK);
            }
        }
        return IntegrationResponse.builder()
                .id(integration.getId())
                .accountId(integration.getAccount().getId())
                .name(integration.getName())
                .type(integration.getType().name())
                .pushStatus(integration.getPushStatus().name())
                .lifecycle(integration.getLifecycle().name())
                .pushMode(integration.getPushMode().name())
                .intervalSeconds(integration.getIntervalSeconds())
                .config(integration.getConfig())
                .bindings(integration.getBindings().stream()
                        .map(b -> IntegrationBindingDto.builder()
                                .groupCode(b.getGroupCode())
                                .deviceCode(b.getDeviceCode())
                                .build())
                        .collect(Collectors.toList()))
                .paramMaps(integration.getParamMaps().stream()
                        .map(p -> IntegrationParamMapDto.builder()
                                .sourceParameter(p.getSourceParameter())
                                .sourceProfileVersion(p.getSourceProfileVersion())
                                .targetParameter(p.getTargetParameter())
                                .targetUnit(p.getTargetUnit())
                                .flagDefault(p.getFlagDefault())
                                .enabled(p.isEnabled())
                                .build())
                        .collect(Collectors.toList()))
                .secrets(secretsView.isEmpty() ? null : secretsView)
                .createdByUserId(integration.getCreatedByUserId())
                .createdAt(integration.getCreatedAt())
                .updatedAt(integration.getUpdatedAt())
                .haltedAt(integration.getHaltedAt())
                .haltedByUserId(integration.getHaltedByUserId())
                .resumedAt(integration.getResumedAt())
                .resumedByUserId(integration.getResumedByUserId())
                .lastPushStatusSummary(integration.getLastPushStatusSummary())
                .build();
    }

    private static IntegrationType parseType(String type) {
        try {
            return IntegrationType.valueOf(type.trim().toUpperCase(Locale.ROOT));
        } catch (Exception e) {
            throw new ApiException("error.integration.type.invalid", type);
        }
    }

    private static IntegrationPushMode parsePushMode(String pushMode, IntegrationType type) {
        if (pushMode == null || pushMode.isBlank()) {
            return type == IntegrationType.PCB_ODAMS
                    ? IntegrationPushMode.PCB_15MIN
                    : IntegrationPushMode.ON_EVERY_ACCEPTED;
        }
        try {
            return IntegrationPushMode.valueOf(pushMode.trim().toUpperCase(Locale.ROOT));
        } catch (Exception e) {
            throw new ApiException("error.integration.push_mode.invalid", pushMode);
        }
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
