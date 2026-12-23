package com.plantpulse.account.controller;

import com.plantpulse.account.bundle.BundleDefinition;
import com.plantpulse.account.bundle.BundleRegistry;
import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import com.plantpulse.account.repository.AccountRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Bundles", description = "Vertical product bundles available at signup")
public class BundleController {

    private final BundleRegistry bundleRegistry;
    private final AccountRepository accountRepository;

    public BundleController(BundleRegistry bundleRegistry, AccountRepository accountRepository) {
        this.bundleRegistry = bundleRegistry;
        this.accountRepository = accountRepository;
    }

    @GetMapping("/accounts/bundles")
    @Operation(summary = "List available bundles")
    public ResponseEntity<List<Map<String, Object>>> list() {
        List<Map<String, Object>> body = bundleRegistry.enabled().stream()
                .map(this::summary)
                .collect(Collectors.toList());
        return ResponseEntity.ok(body);
    }

    @GetMapping("/accounts/bundles/{code}")
    @Operation(summary = "Get one bundle definition summary")
    public ResponseEntity<Map<String, Object>> get(@PathVariable String code) {
        if ("current".equalsIgnoreCase(code)) {
            return ResponseEntity.notFound().build();
        }
        return bundleRegistry.find(code)
                .filter(BundleDefinition::enabled)
                .map(b -> ResponseEntity.ok(summary(b)))
                .orElse(ResponseEntity.notFound().build());
    }

    /** Authenticated: resolved bundle for the tenant account (not public). */
    @GetMapping("/accounts/bundle")
    @Operation(summary = "Resolved bundle for the authenticated account")
    public ResponseEntity<Map<String, Object>> current(@RequestAttribute("accountId") Long accountId) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new ApiException("error.account.notfound", accountId));
        BundleDefinition bundle = bundleRegistry.find(account.getBundleType())
                .orElseGet(() -> bundleRegistry.require("PLANT_MONITORING"));
        Map<String, Object> body = summary(bundle);
        body.put("accountId", accountId);
        body.put("bundleVersion", account.getBundleVersion());
        return ResponseEntity.ok(body);
    }

    private Map<String, Object> summary(BundleDefinition b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", b.code());
        m.put("version", b.version());
        m.put("name", b.name());
        m.put("description", b.description());
        m.put("icon", b.icon());
        m.put("terminology", b.terminology());
        m.put("groupKinds", b.groupKinds());
        m.put("metrics", b.metrics());
        m.put("deviceTypes", b.deviceTypes());
        m.put("features", b.features());
        Object measurements = b.raw().get("measurements");
        if (measurements != null) {
            m.put("measurements", measurements);
        }
        Object dashboard = b.raw().get("dashboard");
        if (dashboard != null) {
            m.put("dashboard", dashboard);
        }
        return m;
    }
}
