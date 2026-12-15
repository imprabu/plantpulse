package com.plantpulse.account.bulk.handlers;

import com.plantpulse.account.bulk.AuthorizedTargets;
import com.plantpulse.account.bulk.BulkActionHandler;
import com.plantpulse.account.bulk.BulkContext;
import com.plantpulse.account.bulk.BulkItemResult;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Device;
import com.plantpulse.account.model.DeviceStatus;
import com.plantpulse.account.repository.DeviceRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.DeviceService;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class DeviceBulkHandler implements BulkActionHandler {

    public static final String ARCHIVE = "ARCHIVE";
    public static final String MODIFY = "MODIFY";
    static final Set<String> MODIFY_FIELDS = Set.of("model", "serial", "parentDeviceId");
    private static final Map<String, String> PRIVILEGES = Map.of(
            ARCHIVE, "device.provision",
            MODIFY, "device.provision");

    private final DeviceRepository deviceRepository;
    private final DeviceService deviceService;
    private final AuthorizationService authorizationService;

    public DeviceBulkHandler(DeviceRepository deviceRepository,
                             DeviceService deviceService,
                             AuthorizationService authorizationService) {
        this.deviceRepository = deviceRepository;
        this.deviceService = deviceService;
        this.authorizationService = authorizationService;
    }

    @Override
    public String entityType() {
        return "DEVICE";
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
        return "device.view";
    }

    @Override
    public void validatePayload(BulkContext ctx, String action, Map<String, Object> payload) {
        if (!MODIFY.equals(action)) {
            return;
        }
        Set<String> unknown = new TreeSet<>(payload.keySet());
        unknown.removeAll(MODIFY_FIELDS);
        if (!unknown.isEmpty()) {
            throw new ApiException("error.bulk.payload.invalid", "unsupported fields " + unknown);
        }
        if (!payload.containsKey("model") && !payload.containsKey("serial") && !payload.containsKey("parentDeviceId")) {
            throw new ApiException("error.bulk.payload.invalid", "set at least one of model, serial, parentDeviceId");
        }
        if (payload.containsKey("parentDeviceId") && payload.get("parentDeviceId") != null
                && !(payload.get("parentDeviceId") instanceof Number)
                && !(payload.get("parentDeviceId") instanceof String)) {
            throw new ApiException("error.bulk.payload.invalid", "parentDeviceId must be a number");
        }
    }

    @Override
    public AuthorizedTargets authorize(BulkContext ctx, List<Long> ids) {
        Map<Long, Device> byId = deviceRepository.findByAccountIdAndIdIn(ctx.accountId(), ids).stream()
                .collect(Collectors.toMap(Device::getId, Function.identity()));
        List<Long> allowed = new ArrayList<>();
        List<BulkItemResult> denied = new ArrayList<>();
        Map<Long, String> labels = new HashMap<>();
        for (Long id : ids) {
            Device device = byId.get(id);
            if (device == null) {
                denied.add(BulkItemResult.failed(id, null, "Device not found: " + id));
            } else if (!authorizationService.hasGroupAccess(ctx.userId(), ctx.accountId(),
                    device.getGroup().getId().toString(), device.getGroup().getCode())) {
                denied.add(BulkItemResult.failed(id, device.getDeviceCode(), "Not allowed for this device group"));
            } else {
                allowed.add(id);
                labels.put(id, device.getDeviceCode());
            }
        }
        return new AuthorizedTargets(allowed, denied, labels);
    }

    @Override
    public BulkItemResult apply(BulkContext ctx, String action, Long id, String label, Map<String, Object> payload) {
        Device device = deviceRepository.findByIdAndAccountId(id, ctx.accountId())
                .orElseThrow(() -> new ApiException("error.device.notfound", id.toString()));
        String code = device.getDeviceCode();
        if (ARCHIVE.equals(action)) {
            if (device.getStatus() == DeviceStatus.ARCHIVED) {
                return BulkItemResult.skipped(id, code, "Already archived");
            }
            DeviceResponse archived = deviceService.archive(ctx.accountId(), ctx.userId(), id);
            return BulkItemResult.succeeded(id, archived.getDeviceCode(), null);
        }
        if (device.getStatus() == DeviceStatus.ARCHIVED) {
            throw new ApiException("error.device.archived", code);
        }
        UpdateDeviceRequest update = new UpdateDeviceRequest();
        if (payload.containsKey("model")) {
            Object model = payload.get("model");
            update.setModel(model == null ? "" : model.toString());
        }
        if (payload.containsKey("serial")) {
            Object serial = payload.get("serial");
            update.setSerial(serial == null ? "" : serial.toString());
        }
        if (payload.containsKey("parentDeviceId")) {
            Object parent = payload.get("parentDeviceId");
            if (parent == null || "".equals(parent.toString().trim())) {
                update.setParentDeviceId(0L);
            } else if (parent instanceof Number n) {
                update.setParentDeviceId(n.longValue());
            } else {
                update.setParentDeviceId(Long.parseLong(parent.toString().trim()));
            }
        }
        deviceService.update(ctx.accountId(), ctx.userId(), id, update);
        return BulkItemResult.succeeded(id, code, null);
    }
}
