package com.plantpulse.account.controller;

import com.plantpulse.account.dto.CreateCustomRoleRequest;
import com.plantpulse.account.dto.ReplaceRolePrivilegesRequest;
import com.plantpulse.account.dto.RoleResponse;
import com.plantpulse.account.dto.UpdateCustomRoleRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.RoleService;
import com.plantpulse.account.util.LoggingUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;

@RestController
@RequestMapping({"/accounts/roles", "/api/accounts/roles", "/channel/accounts/roles"})
@Tag(name = "Role Management", description = "Role listing and custom role privilege management")
public class RoleController {

    private static final Logger logger = LoggerFactory.getLogger(RoleController.class);
    private final RoleService roleService;
    private final AuthorizationService authorizationService;

    public RoleController(RoleService roleService, AuthorizationService authorizationService) {
        this.roleService = roleService;
        this.authorizationService = authorizationService;
    }

    @GetMapping(produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "List account roles")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<List<RoleResponse>> listRoles(
        @RequestHeader(name = "Authorization", required = false) String authorization
    ) {
        Long accountId = requireAccountId();
        return ResponseEntity.ok(roleService.listRoles(accountId));
    }

    @GetMapping(value = "/{roleId}", produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Get role detail with privileges")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<RoleResponse> getRole(@PathVariable Long roleId,
                                                @RequestAttribute("accountId") Long accountId,
                                                @RequestAttribute("userId") Long userId) {
        requireAny(userId, accountId, "role.read", "account.settings", "role.manage");
        return ResponseEntity.ok(roleService.getRole(accountId, roleId));
    }

    @PostMapping(consumes = org.springframework.http.MediaType.APPLICATION_JSON_VALUE,
        produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Create CUSTOM role")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<RoleResponse> create(@RequestAttribute("accountId") Long accountId,
                                               @RequestAttribute("userId") Long userId,
                                               @Valid @RequestBody CreateCustomRoleRequest request) {
        requireAny(userId, accountId, "role.manage", "account.settings");
        return ResponseEntity.ok(roleService.createCustomRole(accountId, request));
    }

    @PatchMapping(value = "/{roleId}", consumes = org.springframework.http.MediaType.APPLICATION_JSON_VALUE,
        produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Update CUSTOM role metadata")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<RoleResponse> update(@PathVariable Long roleId,
                                               @RequestAttribute("accountId") Long accountId,
                                               @RequestAttribute("userId") Long userId,
                                               @RequestBody UpdateCustomRoleRequest request) {
        requireAny(userId, accountId, "role.manage", "account.settings");
        return ResponseEntity.ok(roleService.updateCustomRole(accountId, roleId, request));
    }

    @PutMapping(value = "/{roleId}/privileges", consumes = org.springframework.http.MediaType.APPLICATION_JSON_VALUE,
        produces = org.springframework.http.MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Replace privileges on CUSTOM role")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<RoleResponse> replacePrivileges(@PathVariable Long roleId,
                                                          @RequestAttribute("accountId") Long accountId,
                                                          @RequestAttribute("userId") Long userId,
                                                          @Valid @RequestBody ReplaceRolePrivilegesRequest request) {
        requireAny(userId, accountId, "role.manage", "account.settings");
        return ResponseEntity.ok(roleService.replacePrivileges(accountId, roleId, request));
    }

    @DeleteMapping("/{roleId}")
    @Operation(summary = "Deactivate CUSTOM role")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<Void> deactivate(@PathVariable Long roleId,
                                           @RequestAttribute("accountId") Long accountId,
                                           @RequestAttribute("userId") Long userId) {
        requireAny(userId, accountId, "role.manage", "account.settings");
        roleService.deactivateCustomRole(accountId, roleId);
        return ResponseEntity.noContent().build();
    }

    private Long requireAccountId() {
        ServletRequestAttributes attr = (ServletRequestAttributes) RequestContextHolder.currentRequestAttributes();
        Object accountIdAttr = attr.getRequest().getAttribute("accountId");
        if (accountIdAttr == null) {
            throw new ApiException("error.account.notfound");
        }
        return (Long) accountIdAttr;
    }

    private void requireAny(Long userId, Long accountId, String... privileges) {
        if (userId == null || accountId == null) {
            throw new ApiException("error.authorization");
        }
        for (String p : privileges) {
            if (authorizationService.hasPrivilege(userId, accountId, p)) {
                return;
            }
        }
        LoggingUtils.logSecurityEvent(logger, "ROLE_AUTHZ_DENIED", "FAILED", "userId", userId);
        throw new ApiException("error.authorization");
    }
}
