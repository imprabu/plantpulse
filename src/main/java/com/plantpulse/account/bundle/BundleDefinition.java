package com.plantpulse.account.bundle;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Merged, validated view of a vertical bundle (after {@code extends} + itemDefaults).
 */
public record BundleDefinition(
        String code,
        int version,
        String name,
        String description,
        String icon,
        boolean enabled,
        Map<String, Object> terminology,
        List<Map<String, Object>> groupKinds,
        List<Map<String, Object>> metrics,
        List<Map<String, Object>> deviceTypes,
        Map<String, Object> features,
        Map<String, Object> raw
) {
    public BundleDefinition {
        terminology = terminology == null ? Map.of() : Map.copyOf(terminology);
        groupKinds = groupKinds == null ? List.of() : List.copyOf(groupKinds);
        metrics = metrics == null ? List.of() : List.copyOf(metrics);
        deviceTypes = deviceTypes == null ? List.of() : List.copyOf(deviceTypes);
        features = features == null ? Map.of() : Map.copyOf(features);
        raw = raw == null ? Map.of() : Collections.unmodifiableMap(raw);
    }
}
