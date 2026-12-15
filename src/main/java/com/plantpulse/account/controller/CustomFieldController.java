package com.plantpulse.account.controller;

import com.plantpulse.account.dto.CreateCustomFieldRequest;
import com.plantpulse.account.dto.CustomFieldDefResponse;
import com.plantpulse.account.dto.UpdateCustomFieldRequest;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.CustomFieldService;
import com.plantpulse.account.service.impl.CustomFieldServiceImpl;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/accounts/custom-fields", "/api/accounts/custom-fields"})
public class CustomFieldController {

    private final CustomFieldService service;
    private final AuthorizationService authorizationService;

    public CustomFieldController(CustomFieldService service, AuthorizationService authorizationService) {
        this.service = service;
        this.authorizationService = authorizationService;
    }

    @GetMapping
    public ResponseEntity<List<CustomFieldDefResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                             @RequestAttribute("userId") Long userId,
                                                             @RequestParam(defaultValue = CustomFieldServiceImpl.ENTITY_DEVICE)
                                                             String entityType) {
        require(userId, accountId, "device.view");
        return ResponseEntity.ok(service.list(accountId, entityType));
    }

    @PostMapping
    public ResponseEntity<CustomFieldDefResponse> create(@RequestAttribute("accountId") Long accountId,
                                                         @RequestAttribute("userId") Long userId,
                                                         @RequestParam(defaultValue = CustomFieldServiceImpl.ENTITY_DEVICE)
                                                         String entityType,
                                                         @Valid @RequestBody CreateCustomFieldRequest request) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(service.create(accountId, entityType, request));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<CustomFieldDefResponse> update(@RequestAttribute("accountId") Long accountId,
                                                         @RequestAttribute("userId") Long userId,
                                                         @PathVariable Long id,
                                                         @RequestBody UpdateCustomFieldRequest request) {
        require(userId, accountId, "device.provision");
        return ResponseEntity.ok(service.update(accountId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deactivate(@RequestAttribute("accountId") Long accountId,
                                           @RequestAttribute("userId") Long userId,
                                           @PathVariable Long id) {
        require(userId, accountId, "device.provision");
        service.deactivate(accountId, id);
        return ResponseEntity.noContent().build();
    }

    private void require(Long userId, Long accountId, String privilege) {
        if (userId == null || accountId == null || !authorizationService.hasPrivilege(userId, accountId, privilege)) {
            throw new ApiException("error.authorization");
        }
    }
}
