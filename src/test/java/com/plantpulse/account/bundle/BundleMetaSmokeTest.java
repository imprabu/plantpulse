package com.plantpulse.account.bundle;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Phase 5 tests-first: bundle dictionary and vertical files are on the classpath.
 */
class BundleMetaSmokeTest {

    @Test
    void metaBasePlantAndFleetArePresent() throws Exception {
        assertResourceContains("bundles/_meta.yml", "metaVersion");
        assertResourceContains("bundles/_base.yml", "singular: Group");
        assertResourceContains("bundles/plant-monitoring.yml", "PLANT_MONITORING");
        assertResourceContains("bundles/fleet.yml", "code: FLEET");
        assertResourceContains("bundles/cold-chain.yml", "COLD_CHAIN");
    }

    @Test
    void plantDoesNotHardcodeNeutralFallbackAsOnlyTerms() throws Exception {
        String plant = new ClassPathResource("bundles/plant-monitoring.yml")
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(plant).contains("singular: Site");
        assertThat(plant).contains("HORIBA_STP");
    }

    private static void assertResourceContains(String path, String needle) throws Exception {
        ClassPathResource res = new ClassPathResource(path);
        assertThat(res.exists()).as(path).isTrue();
        assertThat(res.getContentAsString(StandardCharsets.UTF_8)).contains(needle);
    }
}
