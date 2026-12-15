package com.plantpulse.account.bundle;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BundleValidatorTest {

    @Test
    void plantMonitoringPassesValidationWithDefaults() {
        BundleRegistry registry = new BundleRegistry();
        BundleDefinition plant = registry.require("PLANT_MONITORING");
        assertThat(plant.metrics()).isNotEmpty();
        assertThat(plant.deviceTypes()).isNotEmpty();
        // itemDefaults should fill dataType=number on metrics
        assertThat(plant.metrics().getFirst().get("dataType")).isEqualTo("number");
    }

    @Test
    void coldChainLoadsAsThirdBundle() {
        BundleRegistry registry = new BundleRegistry();
        assertThat(registry.find("COLD_CHAIN")).isPresent();
        assertThat(registry.require("COLD_CHAIN").name()).containsIgnoringCase("cold");
    }

    @Test
    void unknownMetricInIoFails() {
        BundleValidator validator = BundleValidator.fromClasspath();
        Map<String, Object> bad = new HashMap<>();
        bad.put("code", "BAD_BUNDLE");
        bad.put("version", 1);
        bad.put("extends", "_base");
        bad.put("name", "Bad");
        bad.put("description", "Bad");
        bad.put("icon", "x");
        bad.put("enabled", true);
        bad.put("terminology", Map.of("en", Map.of(
                "group", Map.of("singular", "G", "plural", "Gs"),
                "device", Map.of("singular", "D", "plural", "Ds"))));
        bad.put("groupKinds", List.of(Map.of("code", "A", "label", "A")));
        bad.put("metrics", List.of(Map.of("key", "temp", "label", "T", "unit", "C", "aggregate", "avg", "rollup", true)));
        bad.put("deviceTypes", List.of(Map.of(
                "code", "X",
                "label", "X",
                "io", List.of(Map.of("parameter", "p", "metric", "missing_metric", "ingestColumn", "c")))));
        bad.put("dashboard", Map.of("widgets", List.of(Map.of("id", "w", "type", "latestValues", "title", "t"))));
        bad.put("measurements", Map.of("defaultMetrics", List.of("temp")));

        assertThatThrownBy(() -> validator.applyDefaultsAndValidate(bad))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("missing_metric");
    }
}
