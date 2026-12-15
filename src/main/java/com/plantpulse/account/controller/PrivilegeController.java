package com.plantpulse.account.controller;

import com.plantpulse.account.dto.PrivilegeResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.RoleService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping({"/accounts/privileges", "/api/accounts/privileges"})
@Tag(name = "Privileges", description = "Privilege catalog for role-access management")
public class PrivilegeController {

    private final RoleService roleService;
    private final AuthorizationService authorizationService;

    public PrivilegeController(RoleService roleService, AuthorizationService authorizationService) {
        this.roleService = roleService;
        this.authorizationService = authorizationService;
    }

    @GetMapping
    @Operation(summary = "List privilege catalog")
    @SecurityRequirement(name = "bearerAuth")
    @SecurityRequirement(name = "cookieAuth")
    public ResponseEntity<List<PrivilegeResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                        @RequestAttribute("userId") Long userId) {
        requireAny(userId, accountId, "role.read", "account.settings", "role.manage");
        return ResponseEntity.ok(roleService.listPrivileges());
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
        throw new ApiException("error.authorization");
    }
}
