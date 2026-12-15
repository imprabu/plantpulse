package com.plantpulse.account.bundle;

import com.plantpulse.account.model.AccountGroupKind;
import com.plantpulse.account.repository.AccountGroupKindRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/**
 * Copies bundle {@code groupKinds} (and later custom fields) onto a new account.
 */
@Service
public class BundleSeedService {

    private static final Logger log = LoggerFactory.getLogger(BundleSeedService.class);

    private final AccountGroupKindRepository accountGroupKindRepository;

    public BundleSeedService(AccountGroupKindRepository accountGroupKindRepository) {
        this.accountGroupKindRepository = accountGroupKindRepository;
    }

    @Transactional
    public void seedAccount(Long accountId, BundleDefinition bundle) {
        if (accountId == null || bundle == null) {
            return;
        }
        List<Map<String, Object>> kinds = bundle.groupKinds();
        for (Map<String, Object> kind : kinds) {
            String code = String.valueOf(kind.getOrDefault("code", "")).trim();
            if (code.isEmpty()) {
                continue;
            }
            if (accountGroupKindRepository.existsByAccountIdAndCode(accountId, code)) {
                continue;
            }
            AccountGroupKind entity = new AccountGroupKind();
            entity.setAccountId(accountId);
            entity.setCode(code);
            entity.setLabel(String.valueOf(kind.getOrDefault("label", code)));
            entity.setActive(kind.get("active") == null || Boolean.TRUE.equals(kind.get("active")));
            accountGroupKindRepository.save(entity);
        }
        log.info("Seeded {} group kinds for account {} from bundle {}", kinds.size(), accountId, bundle.code());
    }
}
