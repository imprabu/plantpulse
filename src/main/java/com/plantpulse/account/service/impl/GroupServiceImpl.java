package com.plantpulse.account.service.impl;

import com.plantpulse.account.dto.CreateGroupRequest;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.UpdateGroupRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.*;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.repository.MembershipRepository;
import com.plantpulse.account.repository.MembershipGroupRepository;
import com.plantpulse.account.repository.GroupRepository;
import com.plantpulse.account.service.GroupService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class GroupServiceImpl implements GroupService {

    static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> SORTABLE = Set.of("code", "name", "kind", "createdAt");

    private final GroupRepository groupRepository;
    private final AccountRepository accountRepository;
    private final MembershipRepository membershipRepository;
    private final MembershipGroupRepository membershipGroupRepository;
    private final DeviceRepository deviceRepository;
    private final int retentionDays;

    public GroupServiceImpl(GroupRepository groupRepository,
                           AccountRepository accountRepository,
                           MembershipRepository membershipRepository,
                           MembershipGroupRepository membershipGroupRepository,
                           DeviceRepository deviceRepository,
                           @Value("${plantpulse.archive.retention-days:30}") int retentionDays) {
        this.groupRepository = groupRepository;
        this.accountRepository = accountRepository;
        this.membershipRepository = membershipRepository;
        this.membershipGroupRepository = membershipGroupRepository;
        this.deviceRepository = deviceRepository;
        this.retentionDays = retentionDays;
    }

    @Override
    @Transactional
    public GroupResponse create(Long accountId, CreateGroupRequest request) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", String.valueOf(accountId)));
        String code = request.getCode().trim();
        if (groupRepository.existsByAccountIdAndCodeAndStatus(accountId, code, GroupStatus.ACTIVE)) {
            throw new ApiException("error.group.duplicate", code);
        }
        Group group = new Group();
        group.setAccount(account);
        group.setCode(code);
        group.setName(request.getName().trim());
        group.setKind(request.getKind() != null ? request.getKind().trim() : null);
        group.setAddress(request.getAddress() != null ? request.getAddress().trim() : null);
        group.setDescription(request.getDescription() != null ? request.getDescription().trim() : null);
        group.setTimezone(request.getTimezone() == null || request.getTimezone().isBlank() ? "UTC" : request.getTimezone().trim());
        group.setStatus(GroupStatus.ACTIVE);
        return toResponse(groupRepository.save(group));
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupResponse> list(Long accountId, Long userId, GroupStatus status) {
        List<Group> groups = findGroups(accountId, status);

        Membership membership = membershipRepository.findByUserIdAndAccountId(userId, accountId).orElse(null);
        if (membership == null) {
            return List.of();
        }
        if (membership.getGroupScopeMode() == GroupScopeMode.ALL_GROUPS
                || (membership.getRole() != null && Role.ACCOUNT_ADMIN.getCode().equals(membership.getRole().getCode()))) {
            return groups.stream().map(this::toResponse).collect(Collectors.toList());
        }
        Set<Long> allowed = membershipGroupRepository.findByMembershipIdWithGroup(membership.getId()).stream()
                .map(ms -> ms.getGroup().getId())
                .collect(Collectors.toSet());
        return groups.stream().filter(s -> allowed.contains(s.getId())).map(this::toResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public List<GroupResponse> listAllForAccount(Long accountId, GroupStatus status) {
        return findGroups(accountId, status).stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<GroupResponse> page(Long accountId, Long userId, GroupStatus status,
                                           GroupOperationalStatus operationalStatus, String q,
                                           int page, int size, String sort) {
        Membership membership = membershipRepository.findByUserIdAndAccountId(userId, accountId).orElse(null);
        int pageSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        PageRequest request = PageRequest.of(Math.max(0, page), pageSize, parseSort(sort));
        if (membership == null) {
            return new PageResponse<>(List.of(), request.getPageNumber(), pageSize, 0, 0);
        }

        Specification<Group> spec = (root, query, cb) -> cb.equal(root.get("account").get("id"), accountId);
        if (status != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (operationalStatus != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("operationalStatus"), operationalStatus));
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("code")), like, '\\'),
                    cb.like(cb.lower(root.get("name")), like, '\\')));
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
            spec = spec.and((root, query, cb) -> root.get("id").in(allowed));
        }

        Page<Group> result = groupRepository.findAll(spec, request);
        Map<Long, Long> counts = new HashMap<>();
        if (!result.isEmpty()) {
            List<Long> ids = result.getContent().stream().map(Group::getId).toList();
            for (Object[] row : deviceRepository.countActiveByGroupIds(ids)) {
                counts.put((Long) row[0], ((Number) row[1]).longValue());
            }
        }
        return PageResponse.of(result, group -> {
            GroupResponse r = toResponse(group);
            r.setDeviceCount(counts.getOrDefault(group.getId(), 0L));
            return r;
        });
    }

    static Sort parseSort(String sort) {
        String field = "code";
        Sort.Direction direction = Sort.Direction.ASC;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",");
            String candidate = parts[0].trim();
            if (!SORTABLE.contains(candidate)) {
                throw new ApiException("error.group.sort.invalid", candidate);
            }
            field = candidate;
            if (parts.length > 1 && "desc".equalsIgnoreCase(parts[1].trim())) {
                direction = Sort.Direction.DESC;
            }
        }
        Sort primary = Sort.by(direction, field);
        return "code".equals(field) ? primary : primary.and(Sort.by(Sort.Direction.ASC, "code"));
    }

    @Override
    @Transactional(readOnly = true)
    public GroupResponse getById(Long accountId, Long groupId) {
        return toResponse(requireGroup(accountId, groupId));
    }

    @Override
    @Transactional(readOnly = true)
    public GroupResponse getByCode(Long accountId, String code) {
        Group group = groupRepository.findByAccountIdAndCodeAndStatus(accountId, code, GroupStatus.ACTIVE)
                .or(() -> groupRepository.findByAccountIdAndCodeAndStatus(accountId, code, GroupStatus.ARCHIVED))
                .orElseThrow(() -> new ApiException("error.group.notfound", code));
        return toResponse(group);
    }

    @Override
    @Transactional
    public GroupResponse update(Long accountId, Long groupId, UpdateGroupRequest request) {
        Group group = requireGroup(accountId, groupId);
        if (request.getName() != null && !request.getName().isBlank()) {
            group.setName(request.getName().trim());
        }
        if (request.getKind() != null && !request.getKind().isBlank()) {
            group.setKind(request.getKind().trim());
        }
        if (request.getAddress() != null) {
            group.setAddress(request.getAddress().isBlank() ? null : request.getAddress().trim());
        }
        if (request.getDescription() != null) {
            group.setDescription(request.getDescription().isBlank() ? null : request.getDescription().trim());
        }
        if (request.getTimezone() != null && !request.getTimezone().isBlank()) {
            group.setTimezone(request.getTimezone().trim());
        }
        return toResponse(groupRepository.save(group));
    }

    @Override
    @Transactional
    public GroupResponse changeStatus(Long accountId, Long groupId, GroupOperationalStatus operationalStatus) {
        Group group = requireGroup(accountId, groupId);
        if (group.getStatus() == GroupStatus.ARCHIVED) {
            throw new ApiException("error.group.archived", group.getCode());
        }
        if (group.getOperationalStatus() == operationalStatus) {
            return toResponse(group);
        }
        group.setOperationalStatus(operationalStatus);
        return toResponse(groupRepository.save(group));
    }

    @Override
    @Transactional
    public GroupResponse archive(Long accountId, Long groupId) {
        Group group = requireGroup(accountId, groupId);
        if (group.getStatus() == GroupStatus.ARCHIVED) {
            GroupResponse unchanged = toResponse(group);
            unchanged.setAffectedDeviceCount(0);
            return unchanged;
        }
        OffsetDateTime now = OffsetDateTime.now();
        group.setStatus(GroupStatus.ARCHIVED);
        group.setArchivedAt(now);
        Group saved = groupRepository.save(group);
        int archivedDevices = deviceRepository.archiveActiveByGroup(groupId, now);
        GroupResponse response = toResponse(saved);
        response.setAffectedDeviceCount(archivedDevices);
        return response;
    }

    @Override
    @Transactional
    public GroupResponse restore(Long accountId, Long groupId) {
        Group group = requireGroup(accountId, groupId);
        if (group.getStatus() == GroupStatus.ACTIVE) {
            GroupResponse unchanged = toResponse(group);
            unchanged.setAffectedDeviceCount(0);
            return unchanged;
        }
        group.setStatus(GroupStatus.ACTIVE);
        group.setArchivedAt(null);
        Group saved = groupRepository.save(group);
        int restoredDevices = deviceRepository.restoreArchivedWithGroup(groupId, OffsetDateTime.now());
        GroupResponse response = toResponse(saved);
        response.setAffectedDeviceCount(restoredDevices);
        return response;
    }

    private List<Group> findGroups(Long accountId, GroupStatus status) {
        return status == null
                ? groupRepository.findByAccountIdOrderByCodeAsc(accountId)
                : groupRepository.findByAccountIdAndStatusOrderByCodeAsc(accountId, status);
    }

    private Group requireGroup(Long accountId, Long groupId) {
        return groupRepository.findByIdAndAccountId(groupId, accountId)
                .orElseThrow(() -> new ApiException("error.group.notfound", groupId.toString()));
    }

    private GroupResponse toResponse(Group group) {
        boolean archived = group.getStatus() == GroupStatus.ARCHIVED;
        return GroupResponse.builder()
                .id(group.getId())
                .accountId(group.getAccount().getId())
                .code(group.getCode())
                .name(group.getName())
                .kind(group.getKind())
                .address(group.getAddress())
                .description(group.getDescription())
                .timezone(group.getTimezone())
                .status(group.getStatus().name())
                .operationalStatus(group.getOperationalStatus().name())
                .createdAt(group.getCreatedAt())
                .updatedAt(group.getUpdatedAt())
                .archivedAt(group.getArchivedAt())
                .purgeAt(archived && group.getArchivedAt() != null ? group.getArchivedAt().plusDays(retentionDays) : null)
                .archivedDeviceCount(archived ? deviceRepository.countByGroupIdAndArchivedWithGroupTrue(group.getId()) : null)
                .build();
    }
}
