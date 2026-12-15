package com.plantpulse.account.bulk.handlers;

import com.plantpulse.account.bulk.AuthorizedTargets;
import com.plantpulse.account.bulk.BulkActionHandler;
import com.plantpulse.account.bulk.BulkContext;
import com.plantpulse.account.bulk.BulkItemResult;
import com.plantpulse.account.dto.GroupKindResponse;
import com.plantpulse.account.dto.GroupResponse;
import com.plantpulse.account.dto.UpdateGroupRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Group;
import com.plantpulse.account.model.GroupOperationalStatus;
import com.plantpulse.account.model.GroupStatus;
import com.plantpulse.account.repository.GroupRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.GroupKindService;
import com.plantpulse.account.service.GroupService;
import org.springframework.stereotype.Component;

import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class GroupBulkHandler implements BulkActionHandler {

    public static final String ARCHIVE = "ARCHIVE";
    public static final String MODIFY = "MODIFY";
    public static final String STATUS = "STATUS";
    static final Set<String> MODIFY_FIELDS = Set.of("kind", "timezone", "address");
    private static final Map<String, String> PRIVILEGES = Map.of(
            ARCHIVE, "group.archive",
            MODIFY, "group.update",
            STATUS, "group.status");
    private static final int ADDRESS_MAX = 512;

    private final GroupRepository groupRepository;
    private final GroupService groupService;
    private final GroupKindService groupKindService;
    private final AuthorizationService authorizationService;

    public GroupBulkHandler(GroupRepository groupRepository,
                           GroupService groupService,
                           GroupKindService groupKindService,
                           AuthorizationService authorizationService) {
        this.groupRepository = groupRepository;
        this.groupService = groupService;
        this.groupKindService = groupKindService;
        this.authorizationService = authorizationService;
    }

    @Override
    public String entityType() {
        return "GROUP";
    }

    @Override
    public Set<String> actions() {
        return PRIVILEGES.keySet();
    }

    @Override
    public String requiredPrivilege(String action) {
        return PRIVILEGES.get(action);
    }

    @Override
    public String viewPrivilege() {
        return "group.view";
    }

    @Override
    public void validatePayload(BulkContext ctx, String action, Map<String, Object> payload) {
        if (STATUS.equals(action)) {
            if (!Set.of("status").containsAll(payload.keySet()) || text(payload, "status") == null) {
                throw new ApiException("error.bulk.payload.invalid", "set status to ACTIVE or INACTIVE");
            }
            GroupOperationalStatus.parse(text(payload, "status"));
            return;
        }
        if (!MODIFY.equals(action)) {
            return;
        }
        Set<String> unknown = new TreeSet<>(payload.keySet());
        unknown.removeAll(MODIFY_FIELDS);
        if (!unknown.isEmpty()) {
            throw new ApiException("error.bulk.payload.invalid", "unsupported fields " + unknown);
        }
        String kind = text(payload, "kind");
        String timezone = text(payload, "timezone");
        boolean hasAddress = payload.containsKey("address");
        if (kind == null && timezone == null && !hasAddress) {
            throw new ApiException("error.bulk.payload.invalid", "set at least one of kind, timezone, address");
        }
        if (kind != null) {
            boolean known = groupKindService.listForAccount(ctx.accountId()).stream()
                    .map(GroupKindResponse::getCode)
                    .anyMatch(kind::equals);
            if (!known) {
                throw new ApiException("error.group.kind.notfound", kind);
            }
        }
        if (timezone != null) {
            try {
                ZoneId.of(timezone);
            } catch (DateTimeException e) {
                throw new ApiException("error.group.timezone.invalid", timezone);
            }
        }
        if (hasAddress) {
            Object address = payload.get("address");
            if (address != null && !(address instanceof String)) {
                throw new ApiException("error.bulk.payload.invalid", "address must be text");
            }
            if (address != null && ((String) address).length() > ADDRESS_MAX) {
                throw new ApiException("error.bulk.payload.invalid", "address longer than " + ADDRESS_MAX);
            }
        }
    }

    @Override
    public AuthorizedTargets authorize(BulkContext ctx, List<Long> ids) {
        Map<Long, Group> byId = groupRepository.findByAccountIdAndIdIn(ctx.accountId(), ids).stream()
                .collect(Collectors.toMap(Group::getId, Function.identity()));
        List<Long> allowed = new ArrayList<>();
        List<BulkItemResult> denied = new ArrayList<>();
        Map<Long, String> labels = new HashMap<>();
        for (Long id : ids) {
            Group group = byId.get(id);
            if (group == null) {
                denied.add(BulkItemResult.failed(id, null, "Group not found: " + id));
            } else if (!authorizationService.hasGroupAccess(ctx.userId(), ctx.accountId(), id.toString(), null)) {
                denied.add(BulkItemResult.failed(id, group.getCode(), "Not allowed for this group"));
            } else {
                allowed.add(id);
                labels.put(id, group.getCode());
            }
        }
        return new AuthorizedTargets(allowed, denied, labels);
    }

    @Override
    public BulkItemResult apply(BulkContext ctx, String action, Long id, String label, Map<String, Object> payload) {
        Group group = groupRepository.findByIdAndAccountId(id, ctx.accountId())
                .orElseThrow(() -> new ApiException("error.group.notfound", id.toString()));
        String code = group.getCode();
        if (ARCHIVE.equals(action)) {
            if (group.getStatus() == GroupStatus.ARCHIVED) {
                return BulkItemResult.skipped(id, code, "Already archived");
            }
            GroupResponse archived = groupService.archive(ctx.accountId(), id);
            int devices = archived.getAffectedDeviceCount() == null ? 0 : archived.getAffectedDeviceCount();
            return BulkItemResult.succeeded(id, code, Map.of("affectedDeviceCount", devices));
        }
        if (group.getStatus() == GroupStatus.ARCHIVED) {
            throw new ApiException("error.group.archived", code);
        }
        if (STATUS.equals(action)) {
            GroupOperationalStatus target = GroupOperationalStatus.parse(text(payload, "status"));
            if (group.getOperationalStatus() == target) {
                return BulkItemResult.skipped(id, code, "Already " + target.name());
            }
            groupService.changeStatus(ctx.accountId(), id, target);
            return BulkItemResult.succeeded(id, code, null);
        }
        UpdateGroupRequest update = new UpdateGroupRequest();
        update.setKind(text(payload, "kind"));
        update.setTimezone(text(payload, "timezone"));
        if (payload.containsKey("address")) {
            Object address = payload.get("address");
            update.setAddress(address == null ? "" : address.toString());
        }
        groupService.update(ctx.accountId(), id, update);
        return BulkItemResult.succeeded(id, code, null);
    }

    private static String text(Map<String, Object> payload, String key) {
        Object value = payload.get(key);
        if (value == null) {
            return null;
        }
        String s = value.toString().trim();
        return s.isEmpty() ? null : s;
    }
}
