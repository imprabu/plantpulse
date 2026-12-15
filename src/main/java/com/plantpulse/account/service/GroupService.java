package com.plantpulse.account.service;

import com.plantpulse.account.dto.CreateGroupRequest;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.UpdateGroupRequest;
import com.plantpulse.account.model.GroupOperationalStatus;
import com.plantpulse.account.model.GroupStatus;

import java.util.List;

public interface GroupService {
    GroupResponse create(Long accountId, CreateGroupRequest request);
    /** {@code status} null means all statuses. */
    List<GroupResponse> list(Long accountId, Long userId, GroupStatus status);
    List<GroupResponse> listAllForAccount(Long accountId, GroupStatus status);
    /**
     * Scoped page of sites with {@code deviceCount}. {@code q} matches code or name (case-insensitive);
     * {@code sort} is {@code field[,asc|desc]} with field in code, name, kind, createdAt.
     * {@code operationalStatus} null means any.
     */
    PageResponse<GroupResponse> page(Long accountId, Long userId, GroupStatus status,
                                    GroupOperationalStatus operationalStatus, String q,
                                    int page, int size, String sort);
    GroupResponse getById(Long accountId, Long groupId);
    GroupResponse getByCode(Long accountId, String code);
    GroupResponse update(Long accountId, Long groupId, UpdateGroupRequest request);
    /** Sets ACTIVE/INACTIVE; archived sites are rejected with {@code error.group.archived}. Devices are not changed. */
    GroupResponse changeStatus(Long accountId, Long groupId, GroupOperationalStatus operationalStatus);
    /** Archives the group and all its ACTIVE devices. */
    GroupResponse archive(Long accountId, Long groupId);
    /** Restores the group and the devices archived with it. */
    GroupResponse restore(Long accountId, Long groupId);
}
