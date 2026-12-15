package com.plantpulse.account.controller;

import com.plantpulse.account.dto.CreateDeviceRequest;
import com.plantpulse.account.dto.DeviceIoMappingDto;
import com.plantpulse.account.dto.DeviceResponse;
import com.plantpulse.account.dto.PageResponse;
import com.plantpulse.account.dto.UpdateDeviceRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.DeviceStatus;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.DeviceService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping({"/accounts", "/api/accounts", "/channel/accounts"})
public class DeviceController {

    private final DeviceService deviceService;
    private final AuthorizationService authorizationService;

    public DeviceController(DeviceService deviceService, AuthorizationService authorizationService) {
        this.deviceService = deviceService;
        this.authorizationService = authorizationService;
    }

    @PostMapping("/groups/{groupId}/devices")
    public ResponseEntity<DeviceResponse> create(@RequestAttribute("accountId") Long accountId,
                                                 @RequestAttribute("userId") Long userId,
                                                 @PathVariable Long groupId,
                                                 @Valid @RequestBody CreateDeviceRequest request) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(deviceService.create(accountId, userId, groupId, request));
    }

    @GetMapping("/devices")
    public ResponseEntity<List<DeviceResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                     @RequestAttribute(value = "userId", required = false) Long userId,
                                                     @RequestParam(required = false) Long groupId,
                                                     @RequestParam(required = false) String groupCode,
                                                     @RequestParam(required = false) String deviceType,
                                                     @RequestParam(defaultValue = "false") boolean includeArchived,
                                                     HttpServletRequest httpRequest) {
        if (isChannel(httpRequest)) {
            if (accountId == null) {
                throw new ApiException("error.authorization", "accountId required");
            }
            return ResponseEntity.ok(deviceService.listAllForAccount(accountId, groupId, groupCode, deviceType, includeArchived));
        }
        require(userId, accountId, "device.view");
        return ResponseEntity.ok(deviceService.list(accountId, userId, groupId, groupCode, includeArchived));
    }

    @GetMapping("/devices/page")
    public ResponseEntity<PageResponse<DeviceResponse>> page(@RequestAttribute("accountId") Long accountId,
                                                             @RequestAttribute("userId") Long userId,
                                                             @RequestParam(required = false) String status,
                                                             @RequestParam(required = false) Long groupId,
                                                             @RequestParam(required = false) String groupCode,
                                                             @RequestParam(required = false) String deviceType,
                                                             @RequestParam(required = false) String q,
                                                             @RequestParam(defaultValue = "0") int page,
                                                             @RequestParam(defaultValue = "20") int size,
                                                             @RequestParam(required = false) String sort) {
        require(userId, accountId, "device.view");
        return ResponseEntity.ok(deviceService.page(accountId, userId, parseStatus(status), groupId, groupCode,
                deviceType, q, page, size, sort));
    }

    @GetMapping("/devices/{deviceIdOrCode}")
    public ResponseEntity<DeviceResponse> get(@RequestAttribute("accountId") Long accountId,
                                              @RequestAttribute(value = "userId", required = false) Long userId,
                                              @PathVariable String deviceIdOrCode,
                                              HttpServletRequest httpRequest) {
        if (!isChannel(httpRequest)) {
            require(userId, accountId, "device.view");
        }
        try {
            Long id = Long.valueOf(deviceIdOrCode);
            return ResponseEntity.ok(deviceService.getById(accountId, id));
        } catch (NumberFormatException ignored) {
            return ResponseEntity.ok(deviceService.getByCode(accountId, deviceIdOrCode));
        }
    }

    @PatchMapping("/devices/{deviceId}")
    public ResponseEntity<DeviceResponse> update(@RequestAttribute("accountId") Long accountId,
                                                 @RequestAttribute("userId") Long userId,
                                                 @PathVariable Long deviceId,
                                                 @RequestBody UpdateDeviceRequest request) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(deviceService.update(accountId, userId, deviceId, request));
    }

    @PostMapping("/devices/{deviceId}/archive")
    public ResponseEntity<DeviceResponse> archive(@RequestAttribute("accountId") Long accountId,
                                                  @RequestAttribute("userId") Long userId,
                                                  @PathVariable Long deviceId) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(deviceService.archive(accountId, userId, deviceId));
    }

    @PostMapping("/devices/{deviceId}/restore")
    public ResponseEntity<DeviceResponse> restore(@RequestAttribute("accountId") Long accountId,
                                                  @RequestAttribute("userId") Long userId,
                                                  @PathVariable Long deviceId) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(deviceService.restore(accountId, userId, deviceId));
    }

    @GetMapping("/devices/{deviceIdOrCode}/io-mappings")
    public ResponseEntity<List<DeviceIoMappingDto>> getIoMappings(@RequestAttribute("accountId") Long accountId,
                                                                  @RequestAttribute(value = "userId", required = false) Long userId,
                                                                  @PathVariable String deviceIdOrCode,
                                                                  HttpServletRequest httpRequest) {
        if (!isChannel(httpRequest)) {
            require(userId, accountId, "device.view");
        }
        try {
            Long id = Long.valueOf(deviceIdOrCode);
            return ResponseEntity.ok(deviceService.getIoMappings(accountId, id));
        } catch (NumberFormatException ignored) {
            return ResponseEntity.ok(deviceService.getIoMappingsByDeviceCode(accountId, deviceIdOrCode));
        }
    }

    @PutMapping("/devices/{deviceId}/io-mappings")
    public ResponseEntity<List<DeviceIoMappingDto>> putIoMappings(@RequestAttribute("accountId") Long accountId,
                                                                  @RequestAttribute("userId") Long userId,
                                                                  @PathVariable Long deviceId,
                                                                  @Valid @RequestBody List<DeviceIoMappingDto> mappings) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(deviceService.replaceIoMappings(accountId, userId, deviceId, mappings));
    }

    @GetMapping("/device-types/{type}/io-templates")
    public ResponseEntity<List<DeviceIoMappingDto>> getTypeTemplates(@RequestAttribute(value = "accountId", required = false) Long accountId,
                                                                     @RequestAttribute(value = "userId", required = false) Long userId,
                                                                     @PathVariable("type") String type,
                                                                     HttpServletRequest httpRequest) {
        if (!isChannel(httpRequest)) {
            require(userId, accountId, "device.view");
        }
        return ResponseEntity.ok(deviceService.getTypeTemplates(type));
    }

    private DeviceStatus parseStatus(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        try {
            return DeviceStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ApiException("error.device.status.invalid", status);
        }
    }

    private void require(Long userId, Long accountId, String privilege) {
        if (userId == null || accountId == null || !authorizationService.hasPrivilege(userId, accountId, privilege)) {
            throw new ApiException("error.authorization", "Insufficient permissions");
        }
    }

    private boolean isChannel(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri != null && uri.contains("/channel/");
    }
}
