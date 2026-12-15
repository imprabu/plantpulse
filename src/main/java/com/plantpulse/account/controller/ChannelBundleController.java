package com.plantpulse.account.controller;

import com.plantpulse.account.bundle.BundleDefinition;
import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.repository.AccountRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * S2S Channel API: telemetry-ingest (and peers) load the account's bundle catalog.
 * Browser clients must not call {@code /channel/**}.
 */
@RestController
@RequestMapping("/channel")
@Tag(name = "Channel Bundles", description = "S2S bundle catalog for account")
public class ChannelBundleController {

    private final BundleRegistry bundleRegistry;
    private final AccountRepository accountRepository;

    public ChannelBundleController(BundleRegistry bundleRegistry, AccountRepository accountRepository) {
        this.bundleRegistry = bundleRegistry;
        this.accountRepository = accountRepository;
    }

    @GetMapping("/accounts/{accountId}/bundle")
    @Operation(summary = "Resolved bundle catalog for an account")
    public ResponseEntity<Map<String, Object>> accountBundle(
            @PathVariable Long accountId,
            HttpServletRequest request) {
        requireChannelPath(request);
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", accountId));
        BundleDefinition bundle = bundleRegistry.find(account.getBundleType())
                .orElseGet(() -> bundleRegistry.require("PLANT_MONITORING"));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("accountId", accountId);
        body.put("bundleType", bundle.code());
        body.put("bundleVersion", account.getBundleVersion());
        body.put("name", bundle.name());
        body.put("terminology", bundle.terminology());
        body.put("groupKinds", bundle.groupKinds());
        body.put("metrics", bundle.metrics());
        body.put("deviceTypes", bundle.deviceTypes());
        body.put("features", bundle.features());
        return ResponseEntity.ok(body);
    }

    private static void requireChannelPath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (uri == null || !uri.contains("/channel/")) {
            throw new ApiException("error.authorization",
                    "This endpoint requires channel authentication via /channel/**");
        }
    }
}
