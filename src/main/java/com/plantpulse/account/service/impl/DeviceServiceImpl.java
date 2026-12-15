package com.plantpulse.account.service.impl;

import com.plantpulse.account.bundle.BundleDefinition;
import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.dto.CreateDeviceRequest;
import com.plantpulse.account.dto.DeviceIoMappingDto;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.*;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.CustomFieldService;
import com.plantpulse.account.service.DeviceService;
import com.plantpulse.account.service.GroupService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class DeviceServiceImpl implements DeviceService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> SORTABLE = Set.of("deviceCode", "deviceType", "model", "createdAt", "status");

    private final DeviceRepository deviceRepository;
    private final DeviceIoMappingRepository deviceIoMappingRepository;
    private final DeviceTypeIoTemplateRepository deviceTypeIoTemplateRepository;
    private final GroupRepository groupRepository;
    private final AccountRepository accountRepository;
    private final MembershipRepository membershipRepository;
    private final MembershipGroupRepository membershipGroupRepository;
    private final AuthorizationService authorizationService;
    private final CustomFieldService deviceCustomFieldService;
    private final GroupService groupService;
    private final BundleRegistry bundleRegistry;

    public DeviceServiceImpl(DeviceRepository deviceRepository,
                             DeviceIoMappingRepository deviceIoMappingRepository,
                             DeviceTypeIoTemplateRepository deviceTypeIoTemplateRepository,
                             GroupRepository groupRepository,
                             AccountRepository accountRepository,
                             MembershipRepository membershipRepository,
                             MembershipGroupRepository membershipGroupRepository,
                             AuthorizationService authorizationService,
                             CustomFieldService deviceCustomFieldService,
                             GroupService groupService,
                             BundleRegistry bundleRegistry) {
        this.deviceRepository = deviceRepository;
        this.deviceIoMappingRepository = deviceIoMappingRepository;
        this.deviceTypeIoTemplateRepository = deviceTypeIoTemplateRepository;
        this.groupRepository = groupRepository;
        this.accountRepository = accountRepository;
        this.membershipRepository = membershipRepository;
        this.membershipGroupRepository = membershipGroupRepository;
        this.authorizationService = authorizationService;
        this.deviceCustomFieldService = deviceCustomFieldService;
        this.groupService = groupService;
        this.bundleRegistry = bundleRegistry;
    }

    @Override
    @Transactional
    public DeviceResponse create(Long accountId, Long userId, Long groupId, CreateDeviceRequest request) {
        Group group = groupRepository.findByIdAndAccountId(groupId, accountId)
                .orElseThrow(() -> new ApiException("error.group.notfound", groupId.toString()));
        requireGroupAccess(userId, accountId, group);
        if (group.getStatus() == GroupStatus.ARCHIVED) {
            throw new ApiException("error.group.archived", group.getCode());
        }

        String deviceCode = request.getDeviceCode().trim();
        String deviceType = request.getDeviceType().trim();
        validateDeviceType(accountId, deviceType);
        if (deviceRepository.existsByGroupIdAndDeviceCodeAndStatus(groupId, deviceCode, DeviceStatus.ACTIVE)) {
            throw new ApiException("error.device.duplicate", deviceCode);
        }

        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", String.valueOf(accountId)));

        Device device = new Device();
        device.setAccount(account);
        device.setGroup(group);
        device.setDeviceCode(deviceCode);
        device.setDeviceType(deviceType);
        device.setModel(blankToNull(request.getModel()));
        device.setSerial(blankToNull(request.getSerial()));
        if (request.getParentDeviceId() != null) {
            device.setParentDeviceId(request.getParentDeviceId());
        }
        device.setStatus(DeviceStatus.ACTIVE);
        device = deviceRepository.save(device);

        seedMappingsFromTemplate(device);
        if (request.getCustomFields() != null && !request.getCustomFields().isEmpty()) {
            deviceCustomFieldService.saveValues(accountId, device.getId(), request.getCustomFields());
        }
        return toResponse(device);
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeviceResponse> list(Long accountId, Long userId, Long groupId, String groupCode, boolean includeArchived) {
        List<Device> devices = loadDevices(accountId, groupId, groupCode, null, includeArchived);
        return devices.stream()
                .filter(d -> authorizationService.hasGroupAccess(userId, accountId, d.getGroup().getId().toString(), d.getGroup().getCode()))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeviceResponse> listAllForAccount(Long accountId, Long groupId, String groupCode, String deviceType,
                                                  boolean includeArchived) {
        return loadDevices(accountId, groupId, groupCode, deviceType, includeArchived).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<DeviceResponse> page(Long accountId, Long userId, DeviceStatus status, Long groupId,
                                             String groupCode, String deviceType, String q,
                                             int page, int size, String sort) {
        Membership membership = membershipRepository.findByUserIdAndAccountId(userId, accountId).orElse(null);
        int pageSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        PageRequest request = PageRequest.of(Math.max(0, page), pageSize, parseSort(sort));
        if (membership == null) {
            return new PageResponse<>(List.of(), request.getPageNumber(), pageSize, 0, 0);
        }

        Long resolvedGroupId = groupId;
        if (resolvedGroupId == null && groupCode != null && !groupCode.isBlank()) {
            Group group = groupRepository.findByAccountIdAndCodeAndStatus(accountId, groupCode.trim(), GroupStatus.ACTIVE)
                    .or(() -> groupRepository.findByAccountIdAndCodeAndStatus(accountId, groupCode.trim(), GroupStatus.ARCHIVED))
                    .orElseThrow(() -> new ApiException("error.group.notfound", groupCode));
            resolvedGroupId = group.getId();
        }

        Specification<Device> spec = (root, query, cb) -> cb.equal(root.get("account").get("id"), accountId);
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (resolvedGroupId != null) {
            Long gid = resolvedGroupId;
            spec = spec.and((root, query, cb) -> cb.equal(root.get("group").get("id"), gid));
        }
        if (deviceType != null && !deviceType.isBlank()) {
            String type = deviceType.trim();
            spec = spec.and((root, query, cb) -> cb.equal(root.get("deviceType"), type));
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("deviceCode")), like, '\\'),
                    cb.like(cb.lower(root.get("model")), like, '\\'),
                    cb.like(cb.lower(root.get("serial")), like, '\\')));
        }

        boolean allGroups = membership.getGroupScopeMode() == GroupScopeMode.ALL_GROUPS
                || (membership.getRole() != null && Role.ACCOUNT_ADMIN.getCode().equals(membership.getRole().getCode()));
        if (!allGroups) {
            Set<Long> allowed = membershipGroupRepository.findByMembershipIdWithGroup(membership.getId()).stream()
                    .map(ms -> ms.getGroup().getId())
                    .collect(Collectors.toSet());
            if (allowed.isEmpty()) {
                return new PageResponse<>(List.of(), request.getPageNumber(), pageSize, 0, 0);
            }
            spec = spec.and((root, query, cb) -> root.get("group").get("id").in(allowed));
        }

        Page<Device> result = deviceRepository.findAll(spec, request);
        return PageResponse.of(result, this::toResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public DeviceResponse getById(Long accountId, Long deviceId) {
        return toResponse(requireDevice(accountId, deviceId));
    }

    @Override
    @Transactional(readOnly = true)
    public DeviceResponse getByCode(Long accountId, String deviceCode) {
        return toResponse(requireDeviceByCode(accountId, deviceCode));
    }

    @Override
    @Transactional
    public DeviceResponse update(Long accountId, Long userId, Long deviceId, UpdateDeviceRequest request) {
        Device device = requireDevice(accountId, deviceId);
        requireGroupAccess(userId, accountId, device.getGroup());
        if (request.getModel() != null) {
            device.setModel(blankToNull(request.getModel()));
        }
        if (request.getSerial() != null) {
            device.setSerial(blankToNull(request.getSerial()));
        }
        boolean cascadeRestore = false;
        Integer affected = null;
        if (request.getStatus() != null && !request.getStatus().isBlank()) {
            DeviceStatus next;
            try {
                next = DeviceStatus.valueOf(request.getStatus().trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new ApiException("error.device.status.invalid", request.getStatus());
            }
            RestoreCascade cascade = applyStatus(accountId, userId, device, next);
            cascadeRestore = cascade.parentGroupRestored();
            affected = cascade.affectedDeviceCount();
        }
        if (request.getParentDeviceId() != null) {
            device.setParentDeviceId(request.getParentDeviceId() == 0L ? null : request.getParentDeviceId());
        }
        device = deviceRepository.save(device);
        if (request.getCustomFields() != null) {
            deviceCustomFieldService.saveValues(accountId, device.getId(), request.getCustomFields());
        }
        DeviceResponse response = toResponse(device);
        if (cascadeRestore) {
            response.setParentGroupRestored(true);
            response.setAffectedDeviceCount(affected);
        }
        return response;
    }

    @Override
    @Transactional
    public DeviceResponse archive(Long accountId, Long userId, Long deviceId) {
        Device device = requireDevice(accountId, deviceId);
        requireGroupAccess(userId, accountId, device.getGroup());
        if (device.getStatus() == DeviceStatus.ARCHIVED) {
            return toResponse(device);
        }
        applyStatus(accountId, userId, device, DeviceStatus.ARCHIVED);
        return toResponse(deviceRepository.save(device));
    }

    @Override
    @Transactional
    public DeviceResponse restore(Long accountId, Long userId, Long deviceId) {
        Device device = requireDevice(accountId, deviceId);
        requireGroupAccess(userId, accountId, device.getGroup());
        if (device.getStatus() == DeviceStatus.ACTIVE) {
            DeviceResponse unchanged = toResponse(device);
            unchanged.setParentGroupRestored(false);
            unchanged.setAffectedDeviceCount(0);
            return unchanged;
        }
        RestoreCascade cascade = applyStatus(accountId, userId, device, DeviceStatus.ACTIVE);
        DeviceResponse response = toResponse(deviceRepository.save(device));
        response.setParentGroupRestored(cascade.parentGroupRestored());
        response.setAffectedDeviceCount(cascade.affectedDeviceCount());
        return response;
    }

    private RestoreCascade applyStatus(Long accountId, Long userId, Device device, DeviceStatus next) {
        if (next == device.getStatus()) {
            return RestoreCascade.none();
        }
        if (next == DeviceStatus.ACTIVE) {
            boolean parentRestored = false;
            int affected = 0;
            Group group = device.getGroup();
            if (group.getStatus() == GroupStatus.ARCHIVED) {
                var groupResp = groupService.restore(accountId, group.getId());
                parentRestored = true;
                affected = groupResp.getAffectedDeviceCount() == null ? 0 : groupResp.getAffectedDeviceCount();
                // refresh group association after restore
                groupRepository.findByIdAndAccountId(group.getId(), accountId).ifPresent(device::setGroup);
            }
            device.setArchivedAt(null);
            device.setArchivedWithGroup(false);
            device.setStatus(DeviceStatus.ACTIVE);
            return new RestoreCascade(parentRestored, affected);
        }
        device.setArchivedAt(OffsetDateTime.now());
        device.setArchivedWithGroup(false);
        device.setStatus(DeviceStatus.ARCHIVED);
        return RestoreCascade.none();
    }

    private record RestoreCascade(boolean parentGroupRestored, Integer affectedDeviceCount) {
        static RestoreCascade none() {
            return new RestoreCascade(false, 0);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeviceIoMappingDto> getIoMappings(Long accountId, Long deviceId) {
        requireDevice(accountId, deviceId);
        return deviceIoMappingRepository.findByDeviceIdOrderBySortOrderAsc(deviceId).stream()
                .map(this::toMappingDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeviceIoMappingDto> getIoMappingsByDeviceCode(Long accountId, String deviceCode) {
        Device device = requireDeviceByCode(accountId, deviceCode);
        return deviceIoMappingRepository.findByDeviceIdOrderBySortOrderAsc(device.getId()).stream()
                .map(this::toMappingDto)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public List<DeviceIoMappingDto> replaceIoMappings(Long accountId, Long userId, Long deviceId,
                                                      List<DeviceIoMappingDto> mappings) {
        Device device = requireDevice(accountId, deviceId);
        requireGroupAccess(userId, accountId, device.getGroup());
        if (mappings == null || mappings.isEmpty()) {
            throw new ApiException("error.device.io.empty", "At least one IO mapping is required");
        }
        Set<String> params = new HashSet<>();
        Set<String> keys = new HashSet<>();
        for (DeviceIoMappingDto dto : mappings) {
            if (!params.add(dto.getDeviceMetricParameter().trim())) {
                throw new ApiException("error.device.io.duplicate_param", dto.getDeviceMetricParameter());
            }
            if (!keys.add(dto.getInternalKey().trim())) {
                throw new ApiException("error.device.io.duplicate_key", dto.getInternalKey());
            }
        }
        deviceIoMappingRepository.deleteByDeviceId(deviceId);
        deviceIoMappingRepository.flush();
        int order = 0;
        List<DeviceIoMapping> saved = new ArrayList<>();
        for (DeviceIoMappingDto dto : mappings) {
            DeviceIoMapping mapping = new DeviceIoMapping();
            mapping.setDevice(device);
            mapping.setDeviceMetricParameter(dto.getDeviceMetricParameter().trim());
            mapping.setInternalKey(dto.getInternalKey().trim());
            mapping.setIngestColumn(dto.getIngestColumn().trim());
            mapping.setUnit(blankToNull(dto.getUnit()));
            mapping.setDataType(dto.getDataType() == null || dto.getDataType().isBlank() ? "float" : dto.getDataType().trim());
            mapping.setSortOrder(dto.getSortOrder() != null ? dto.getSortOrder() : order++);
            mapping.setEnabled(dto.getEnabled() == null || dto.getEnabled());
            saved.add(deviceIoMappingRepository.save(mapping));
        }
        return saved.stream().map(this::toMappingDto).collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<DeviceIoMappingDto> getTypeTemplates(String deviceType) {
        return deviceTypeIoTemplateRepository.findByDeviceTypeOrderBySortOrderAsc(deviceType).stream()
                .map(t -> DeviceIoMappingDto.builder()
                        .id(t.getId())
                        .deviceMetricParameter(t.getDeviceMetricParameter())
                        .internalKey(t.getInternalKey())
                        .ingestColumn(t.getIngestColumn())
                        .unit(t.getUnit())
                        .dataType(t.getDataType())
                        .sortOrder(t.getSortOrder())
                        .enabled(true)
                        .build())
                .collect(Collectors.toList());
    }

    private void validateDeviceType(Long accountId, String deviceType) {
        Account account = accountRepository.findById(accountId).orElse(null);
        if (account == null || account.getBundleType() == null) {
            return;
        }
        Optional<BundleDefinition> bundle = bundleRegistry.find(account.getBundleType());
        if (bundle.isEmpty() || bundle.get().deviceTypes().isEmpty()) {
            return;
        }
        boolean known = bundle.get().deviceTypes().stream()
                .anyMatch(m -> deviceType.equals(String.valueOf(m.get("code"))));
        if (!known) {
            throw new ApiException("error.device.type.invalid", deviceType);
        }
    }

    private void seedMappingsFromTemplate(Device device) {
        List<DeviceTypeIoTemplate> templates =
                deviceTypeIoTemplateRepository.findByDeviceTypeOrderBySortOrderAsc(device.getDeviceType());
        for (DeviceTypeIoTemplate template : templates) {
            DeviceIoMapping mapping = new DeviceIoMapping();
            mapping.setDevice(device);
            mapping.setDeviceMetricParameter(template.getDeviceMetricParameter());
            mapping.setInternalKey(template.getInternalKey());
            mapping.setIngestColumn(template.getIngestColumn());
            mapping.setUnit(template.getUnit());
            mapping.setDataType(template.getDataType());
            mapping.setSortOrder(template.getSortOrder());
            mapping.setEnabled(true);
            deviceIoMappingRepository.save(mapping);
        }
    }

    private List<Device> loadDevices(Long accountId, Long groupId, String groupCode, String deviceType,
                                     boolean includeArchived) {
        Long resolvedGroupId = groupId;
        if (resolvedGroupId == null && groupCode != null && !groupCode.isBlank()) {
            Group group = groupRepository.findByAccountIdAndCodeAndStatus(
                            accountId, groupCode.trim(), GroupStatus.ACTIVE)
                    .orElseThrow(() -> new ApiException("error.group.notfound", groupCode));
            resolvedGroupId = group.getId();
        }
        List<Device> devices;
        if (resolvedGroupId != null) {
            devices = includeArchived
                    ? deviceRepository.findByAccountIdAndGroupIdOrderByDeviceCodeAsc(accountId, resolvedGroupId)
                    : deviceRepository.findByAccountIdAndGroupIdAndStatusOrderByDeviceCodeAsc(accountId, resolvedGroupId, DeviceStatus.ACTIVE);
        } else {
            devices = includeArchived
                    ? deviceRepository.findByAccountIdOrderByDeviceCodeAsc(accountId)
                    : deviceRepository.findByAccountIdAndStatusOrderByDeviceCodeAsc(accountId, DeviceStatus.ACTIVE);
        }
        if (deviceType != null && !deviceType.isBlank()) {
            String type = deviceType.trim();
            devices = devices.stream().filter(d -> type.equals(d.getDeviceType())).collect(Collectors.toList());
        }
        return devices;
    }

    private Device requireDevice(Long accountId, Long deviceId) {
        return deviceRepository.findByIdAndAccountId(deviceId, accountId)
                .orElseThrow(() -> new ApiException("error.device.notfound", deviceId.toString()));
    }

    private Device requireDeviceByCode(Long accountId, String deviceCode) {
        List<Device> matches = deviceRepository.findByAccountIdAndDeviceCodeWithGroup(accountId, deviceCode);
        if (matches.isEmpty()) {
            throw new ApiException("error.device.notfound", deviceCode);
        }
        return matches.stream()
                .sorted(Comparator
                        .comparing((Device d) -> d.getStatus() != DeviceStatus.ACTIVE)
                        .thenComparing(Device::getId))
                .findFirst()
                .orElseThrow(() -> new ApiException("error.device.notfound", deviceCode));
    }

    private void requireGroupAccess(Long userId, Long accountId, Group group) {
        if (userId != null && !authorizationService.hasGroupAccess(userId, accountId, group.getId().toString(), group.getCode())) {
            throw new ApiException("error.authorization", "No access to group " + group.getCode());
        }
    }

    static Sort parseSort(String sort) {
        String field = "deviceCode";
        Sort.Direction direction = Sort.Direction.ASC;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",");
            String candidate = parts[0].trim();
            if (!SORTABLE.contains(candidate)) {
                throw new ApiException("error.device.sort.invalid", candidate);
            }
            field = candidate;
            if (parts.length > 1 && "desc".equalsIgnoreCase(parts[1].trim())) {
                direction = Sort.Direction.DESC;
            }
        }
        Sort primary = Sort.by(direction, field);
        return "deviceCode".equals(field) ? primary : primary.and(Sort.by(Sort.Direction.ASC, "deviceCode"));
    }

    private DeviceResponse toResponse(Device device) {
        Group group = device.getGroup();
        Long accountId = device.getAccount().getId();
        Map<String, Object> customFields = deviceCustomFieldService.valuesForDevice(accountId, device.getId());
        return DeviceResponse.builder()
                .id(device.getId())
                .accountId(accountId)
                .groupId(group.getId())
                .groupCode(group.getCode())
                .deviceCode(device.getDeviceCode())
                .deviceType(device.getDeviceType())
                .model(device.getModel())
                .serial(device.getSerial())
                .parentDeviceId(device.getParentDeviceId())
                .status(device.getStatus().name())
                .archivedAt(device.getArchivedAt())
                .archivedWithGroup(device.isArchivedWithGroup())
                .customFields(customFields)
                .createdAt(device.getCreatedAt())
                .updatedAt(device.getUpdatedAt())
                .build();
    }

    private DeviceIoMappingDto toMappingDto(DeviceIoMapping mapping) {
        return DeviceIoMappingDto.builder()
                .id(mapping.getId())
                .deviceMetricParameter(mapping.getDeviceMetricParameter())
                .internalKey(mapping.getInternalKey())
                .ingestColumn(mapping.getIngestColumn())
                .unit(mapping.getUnit())
                .dataType(mapping.getDataType())
                .sortOrder(mapping.getSortOrder())
                .enabled(mapping.isEnabled())
                .build();
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }
}
