package com.plantpulse.account.bundle;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class BundleRegistryTest {

    @Test
    void loadsPlantAndFleetFromClasspath() {
        BundleRegistry registry = new BundleRegistry();
        assertThat(registry.find("PLANT_MONITORING")).isPresent();
        assertThat(registry.find("FLEET")).isPresent();
        assertThat(registry.find("COLD_CHAIN")).isPresent();
        BundleDefinition plant = registry.require("PLANT_MONITORING");
        assertThat(plant.enabled()).isTrue();
        assertThat(plant.metrics()).isNotEmpty();
        assertThat(plant.deviceTypes().stream().anyMatch(d -> "HORIBA_STP".equals(d.get("code")))).isTrue();
        assertThat(plant.raw().get("measurements")).isInstanceOf(java.util.Map.class);
        assertThat(plant.raw().get("dashboard")).isInstanceOf(java.util.Map.class);
        BundleDefinition cold = registry.require("COLD_CHAIN");
        assertThat(cold.metrics().stream().anyMatch(m -> "temperature".equals(m.get("key")))).isTrue();
    }

    @Test
    void enabledBundlesExcludeMetaFiles() {
        BundleRegistry registry = new BundleRegistry();
        assertThat(registry.enabled().stream().map(BundleDefinition::code))
                .contains("PLANT_MONITORING", "FLEET", "COLD_CHAIN")
                .doesNotContain("_base", "_meta");
    }
}
