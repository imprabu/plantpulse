package com.plantpulse.account.bundle;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class TermRendererTest {

    @Test
    void rendersPlantSiteTerms() {
        BundleDefinition plant = new BundleRegistry().require("PLANT_MONITORING");
        String out = TermRenderer.render(plant, "No {groups.lower} yet — manage {group} access");
        assertThat(out).contains("sites").contains("Site");
        assertThat(out).doesNotContain("{group}");
    }

    @Test
    void rendersColdChainFacilityTerms() {
        BundleDefinition cold = new BundleRegistry().require("COLD_CHAIN");
        String out = TermRenderer.render(cold, "Assign {devices.lower} to a {group}");
        assertThat(out).containsIgnoringCase("sensor");
        assertThat(out).containsIgnoringCase("facility");
    }
}
