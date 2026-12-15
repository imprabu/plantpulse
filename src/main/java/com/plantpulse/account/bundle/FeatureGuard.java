package com.plantpulse.account.bundle;

import com.plantpulse.account.exception.ApiException;
import com.plantpulse.account.model.Account;
import org.springframework.stereotype.Component;

/**
 * Gates product features by the account's bundle {@code features} map.
 */
@Component
public class FeatureGuard {

    private final BundleRegistry bundleRegistry;

    public FeatureGuard(BundleRegistry bundleRegistry) {
        this.bundleRegistry = bundleRegistry;
    }

    public void require(Account account, String featureKey) {
        if (!enabled(account, featureKey)) {
            throw new ApiException("error.feature.disabled", featureKey,
                    account == null ? null : account.getBundleType());
        }
    }

    public boolean enabled(Account account, String featureKey) {
        if (account == null || account.getBundleType() == null) {
            return true;
        }
        return bundleRegistry.find(account.getBundleType())
                .map(b -> {
                    Object v = b.features().get(featureKey);
                    return v == null || Boolean.TRUE.equals(v);
                })
                .orElse(true);
    }
}
