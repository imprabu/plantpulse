package com.plantpulse.account.controller;

import com.plantpulse.account.dto.CreateGroupKindRequest;
import com.plantpulse.account.dto.GroupKindResponse;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.GroupKindService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/accounts/group-kinds", "/api/accounts/group-kinds"})
public class GroupKindController {

    private final GroupKindService groupKindService;
    private final AuthorizationService authorizationService;

    public GroupKindController(GroupKindService groupKindService, AuthorizationService authorizationService) {
        this.groupKindService = groupKindService;
        this.authorizationService = authorizationService;
    }

    @GetMapping
    public ResponseEntity<List<GroupKindResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                       @RequestAttribute("userId") Long userId) {
        require(userId, accountId, "group.view");
        return ResponseEntity.ok(groupKindService.listForAccount(accountId));
    }

    @PostMapping
    public ResponseEntity<GroupKindResponse> create(@RequestAttribute("accountId") Long accountId,
                                                   @RequestAttribute("userId") Long userId,
                                                   @Valid @RequestBody CreateGroupKindRequest request) {
        require(userId, accountId, "group.update");
        return ResponseEntity.ok(groupKindService.createCustom(accountId, request));
    }

    @DeleteMapping("/{kindId}")
    public ResponseEntity<GroupKindResponse> deactivate(@RequestAttribute("accountId") Long accountId,
                                                       @RequestAttribute("userId") Long userId,
                                                       @PathVariable Long kindId) {
        require(userId, accountId, "group.update");
        return ResponseEntity.ok(groupKindService.deactivateCustom(accountId, kindId));
    }

    private void require(Long userId, Long accountId, String privilege) {
        if (userId == null || accountId == null || !authorizationService.hasPrivilege(userId, accountId, privilege)) {
            throw new ApiException("error.authorization");
        }
    }
}
