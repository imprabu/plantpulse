package com.plantpulse.account.controller;

import com.plantpulse.account.bundle.FeatureGuard;
import com.plantpulse.account.dto.*;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.repository.AccountRepository;
import com.plantpulse.account.service.AuthorizationService;
import com.plantpulse.account.service.IntegrationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping({"/accounts/integrations", "/api/accounts/integrations", "/channel/accounts/integrations"})
public class IntegrationController {

    private final IntegrationService integrationService;
    private final AuthorizationService authorizationService;
    private final FeatureGuard featureGuard;
    private final AccountRepository accountRepository;

    public IntegrationController(IntegrationService integrationService,
                                 AuthorizationService authorizationService,
                                 FeatureGuard featureGuard,
                                 AccountRepository accountRepository) {
        this.integrationService = integrationService;
        this.authorizationService = authorizationService;
        this.featureGuard = featureGuard;
        this.accountRepository = accountRepository;
    }

    @GetMapping
    public ResponseEntity<List<IntegrationResponse>> list(@RequestAttribute("accountId") Long accountId,
                                                          @RequestAttribute(value = "userId", required = false) Long userId,
                                                          @RequestParam(defaultValue = "false") boolean includeArchived,
                                                          HttpServletRequest httpRequest) {
        boolean channel = isChannel(httpRequest);
        if (!channel) {
            require(userId, accountId, "integration.view");
        } else if (accountId == null) {
            throw new ApiException("error.authorization", "accountId required");
        }
        return ResponseEntity.ok(integrationService.list(accountId, channel ? null : userId, includeArchived, channel));
    }

    @PostMapping
    public ResponseEntity<IntegrationResponse> create(@RequestAttribute("accountId") Long accountId,
                                                      @RequestAttribute("userId") Long userId,
                                                      @Valid @RequestBody CreateIntegrationRequest request) {
        require(userId, accountId, "integration.manage");
        requireIntegrationsFeature(accountId);
        return ResponseEntity.ok(integrationService.create(accountId, userId, request));
    }

    @GetMapping("/{id}")
    public ResponseEntity<IntegrationResponse> get(@RequestAttribute("accountId") Long accountId,
                                                   @RequestAttribute(value = "userId", required = false) Long userId,
                                                   @PathVariable Long id,
                                                   HttpServletRequest httpRequest) {
        boolean channel = isChannel(httpRequest);
        if (!channel) {
            require(userId, accountId, "integration.view");
        }
        return ResponseEntity.ok(integrationService.get(accountId, channel ? null : userId, id, channel));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<IntegrationResponse> update(@RequestAttribute("accountId") Long accountId,
                                                      @RequestAttribute("userId") Long userId,
                                                      @PathVariable Long id,
                                                      @Valid @RequestBody UpdateIntegrationRequest request) {
        require(userId, accountId, "integration.manage");
        return ResponseEntity.ok(integrationService.update(accountId, userId, id, request));
    }

    @PutMapping("/{id}/secrets")
    public ResponseEntity<IntegrationResponse> putSecrets(@RequestAttribute("accountId") Long accountId,
                                                          @RequestAttribute("userId") Long userId,
                                                          @PathVariable Long id,
                                                          @Valid @RequestBody PutIntegrationSecretsRequest request) {
        require(userId, accountId, "integration.manage");
        return ResponseEntity.ok(integrationService.putSecrets(accountId, userId, id, request.getSecrets()));
    }

    @PostMapping("/{id}/halt")
    public ResponseEntity<IntegrationResponse> halt(@RequestAttribute("accountId") Long accountId,
                                                    @RequestAttribute("userId") Long userId,
                                                    @PathVariable Long id,
                                                    @RequestBody(required = false) HaltResumeRequest request) {
        require(userId, accountId, "integration.manage");
        return ResponseEntity.ok(integrationService.halt(accountId, userId, id, request));
    }

    @PostMapping("/{id}/resume")
    public ResponseEntity<IntegrationResponse> resume(@RequestAttribute("accountId") Long accountId,
                                                      @RequestAttribute("userId") Long userId,
                                                      @PathVariable Long id,
                                                      @RequestBody(required = false) HaltResumeRequest request) {
        require(userId, accountId, "integration.manage");
        return ResponseEntity.ok(integrationService.resume(accountId, userId, id, request));
    }

    @PostMapping("/{id}/archive")
    public ResponseEntity<IntegrationResponse> archive(@RequestAttribute("accountId") Long accountId,
                                                       @RequestAttribute("userId") Long userId,
                                                       @PathVariable Long id) {
        require(userId, accountId, "integration.manage");
        return ResponseEntity.ok(integrationService.archive(accountId, userId, id));
    }

    private void require(Long userId, Long accountId, String privilege) {
        if (userId == null || accountId == null || !authorizationService.hasPrivilege(userId, accountId, privilege)) {
            throw new ApiException("error.authorization", "Insufficient permissions");
        }
    }

    private void requireIntegrationsFeature(Long accountId) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", accountId));
        featureGuard.require(account, "integrations");
    }

    private boolean isChannel(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri != null && uri.contains("/channel/");
    }
}
