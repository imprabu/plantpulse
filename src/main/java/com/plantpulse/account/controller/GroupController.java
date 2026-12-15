package com.plantpulse.account.controller;

import com.plantpulse.account.dto.ChangeGroupStatusRequest;
import com.plantpulse.account.dto.CreateGroupRequest;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.GroupPurgeResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.UpdateGroupRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.GroupOperationalStatus;
import com.plantpulse.account.model.GroupStatus;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.GroupPurgeService;
import com.plantpulse.account.service.GroupService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping({"/accounts/groups", "/api/accounts/groups", "/channel/accounts/groups"})
public class GroupController {

    private final GroupService groupService;
    private final GroupPurgeService groupPurgeService;
    private final AuthorizationService authorizationService;

    public GroupController(GroupService groupService,
                          GroupPurgeService groupPurgeService,
                          AuthorizationService authorizationService) {
        this.groupService = groupService;
        this.groupPurgeService = groupPurgeService;
        this.authorizationService = authorizationService;
    }

    @PostMapping
    public ResponseEntity<GroupResponse> create(@RequestAttribute("accountId") Long accountId,
                                               @RequestAttribute("userId") Long userId,
                                               @Valid @RequestBody CreateGroupRequest request) {
        require(userId, accountId, "group.create");
        return ResponseEntity.ok(groupService.create(accountId, request));
    }

    /**
     * {@code status}: ACTIVE (default), ARCHIVED or ALL. {@code includeArchived=true} is kept as an alias for ALL.
     */
    @GetMapping
    public ResponseEntity<List<GroupResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                   @RequestAttribute(value = "userId", required = false) Long userId,
                                                   @RequestParam(required = false) String status,
                                                   @RequestParam(defaultValue = "false") boolean includeArchived,
                                                   HttpServletRequest httpRequest) {
        GroupStatus filter = parseStatus(status, includeArchived);
        if (isChannel(httpRequest)) {
            if (accountId == null) {
                throw new ApiException("error.authorization", "accountId required");
            }
            return ResponseEntity.ok(groupService.listAllForAccount(accountId, filter));
        }
        require(userId, accountId, "group.view");
        return ResponseEntity.ok(groupService.list(accountId, userId, filter));
    }

    /** Paged, searchable list for the console; {@code GET /} keeps returning the full list. */
    @GetMapping("/page")
    public ResponseEntity<PageResponse<GroupResponse>> page(@RequestAttribute("accountId") Long accountId,
                                                           @RequestAttribute("userId") Long userId,
                                                           @RequestParam(required = false) String status,
                                                           @RequestParam(required = false) String operationalStatus,
                                                           @RequestParam(required = false) String q,
                                                           @RequestParam(defaultValue = "0") int page,
                                                           @RequestParam(defaultValue = "20") int size,
                                                           @RequestParam(required = false) String sort) {
        require(userId, accountId, "group.view");
        GroupOperationalStatus opStatus = operationalStatus == null || operationalStatus.isBlank()
                ? null : GroupOperationalStatus.parse(operationalStatus);
        return ResponseEntity.ok(groupService.page(accountId, userId, parseStatus(status, false), opStatus,
                q, page, size, sort));
    }

    /** Channel: tombstones for sites hard-deleted after the archive retention window. */
    @GetMapping("/purges")
    public ResponseEntity<List<GroupPurgeResponse>> purges(@RequestAttribute("accountId") Long accountId,
                                                          @RequestParam(required = false)
                                                          @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime since,
                                                          HttpServletRequest httpRequest) {
        if (!isChannel(httpRequest)) {
            throw new ApiException("error.authorization", "Channel only");
        }
        return ResponseEntity.ok(groupPurgeService.listPurges(accountId, since));
    }

    @GetMapping("/{groupCode}")
    public ResponseEntity<GroupResponse> getByCode(@RequestAttribute("accountId") Long accountId,
                                                  @RequestAttribute(value = "userId", required = false) Long userId,
                                                  @PathVariable String groupCode,
                                                  HttpServletRequest httpRequest) {
        Long numericId = parseId(groupCode);
        if (!isChannel(httpRequest)) {
            require(userId, accountId, "group.view");
            requireGroupAccess(userId, accountId, numericId, numericId == null ? groupCode : null);
        }
        return ResponseEntity.ok(numericId != null
                ? groupService.getById(accountId, numericId)
                : groupService.getByCode(accountId, groupCode));
    }

    @PatchMapping("/{groupId}")
    public ResponseEntity<GroupResponse> update(@RequestAttribute("accountId") Long accountId,
                                               @RequestAttribute("userId") Long userId,
                                               @PathVariable Long groupId,
                                               @RequestBody UpdateGroupRequest request) {
        require(userId, accountId, "group.update");
        requireGroupAccess(userId, accountId, groupId, null);
        return ResponseEntity.ok(groupService.update(accountId, groupId, request));
    }

    /** Marks the group ACTIVE or INACTIVE. Separate from archive; devices are untouched. */
    @PostMapping("/{groupId}/status")
    public ResponseEntity<GroupResponse> changeStatus(@RequestAttribute("accountId") Long accountId,
                                                     @RequestAttribute("userId") Long userId,
                                                     @PathVariable Long groupId,
                                                     @Valid @RequestBody ChangeGroupStatusRequest request) {
        require(userId, accountId, "group.status");
        requireGroupAccess(userId, accountId, groupId, null);
        return ResponseEntity.ok(groupService.changeStatus(accountId, groupId,
                GroupOperationalStatus.parse(request.getStatus())));
    }

    /** Archives the group and all its ACTIVE devices. */
    @PostMapping("/{groupId}/archive")
    public ResponseEntity<GroupResponse> archive(@RequestAttribute("accountId") Long accountId,
                                                @RequestAttribute("userId") Long userId,
                                                @PathVariable Long groupId) {
        require(userId, accountId, "group.archive");
        requireGroupAccess(userId, accountId, groupId, null);
        return ResponseEntity.ok(groupService.archive(accountId, groupId));
    }

    /** Restores the group and the devices that were archived with it. */
    @PostMapping("/{groupId}/restore")
    public ResponseEntity<GroupResponse> restore(@RequestAttribute("accountId") Long accountId,
                                                @RequestAttribute("userId") Long userId,
                                                @PathVariable Long groupId) {
        require(userId, accountId, "group.archive");
        requireGroupAccess(userId, accountId, groupId, null);
        return ResponseEntity.ok(groupService.restore(accountId, groupId));
    }

    private void require(Long userId, Long accountId, String privilege) {
        if (userId == null || accountId == null || !authorizationService.hasPrivilege(userId, accountId, privilege)) {
            throw new ApiException("error.authorization", "Insufficient permissions");
        }
    }

    private void requireGroupAccess(Long userId, Long accountId, Long groupId, String groupCode) {
        String id = groupId != null ? groupId.toString() : null;
        if (!authorizationService.hasGroupAccess(userId, accountId, id, groupCode)) {
            throw new ApiException("error.authorization", "Insufficient permissions");
        }
    }

    private static GroupStatus parseStatus(String status, boolean includeArchived) {
        if (status == null || status.isBlank()) {
            return includeArchived ? null : GroupStatus.ACTIVE;
        }
        String s = status.trim().toUpperCase(Locale.ROOT);
        if ("ALL".equals(s)) {
            return null;
        }
        try {
            return GroupStatus.valueOf(s);
        } catch (IllegalArgumentException e) {
            throw new ApiException("error.group.status.invalid", status);
        }
    }

    private static Long parseId(String segment) {
        try {
            return Long.valueOf(segment);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private boolean isChannel(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri != null && uri.contains("/channel/");
    }
}
