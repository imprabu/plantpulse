package com.plantpulse.account.contract;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Phase 2 migration smoke: schema uses group vocabulary after 20260415 rename.
 */
@SpringBootTest
@ActiveProfiles("test")
class GroupMigrationSmokeTest {

    @Autowired private JdbcTemplate jdbc;

    @Test
    void currentSchemaUsesGroupVocabulary() {
        Integer groups = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='groups'",
                Integer.class);
        assertThat(groups).isEqualTo(1);

        Integer groupIdCol = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='devices' AND column_name='group_id'",
                Integer.class);
        assertThat(groupIdCol).isEqualTo(1);

        Integer membershipGroups = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='membership_groups'",
                Integer.class);
        assertThat(membershipGroups).isEqualTo(1);

        Integer customDefs = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name='custom_field_defs'",
                Integer.class);
        assertThat(customDefs).isEqualTo(1);

        Integer entityTypeCol = jdbc.queryForObject(
                "SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='custom_field_defs' AND column_name='entity_type'",
                Integer.class);
        assertThat(entityTypeCol).isEqualTo(1);

        Long groupPrivs = jdbc.queryForObject(
                "SELECT COUNT(*) FROM privileges WHERE code LIKE 'group.%'",
                Long.class);
        assertThat(groupPrivs).isGreaterThan(0L);

        Long sitePrivs = jdbc.queryForObject(
                "SELECT COUNT(*) FROM privileges WHERE code LIKE 'site.%'",
                Long.class);
        assertThat(sitePrivs).isEqualTo(0L);

        Long allGroups = jdbc.queryForObject(
                "SELECT COUNT(*) FROM memberships WHERE group_scope_mode = 'ALL_GROUPS'",
                Long.class);
        assertThat(allGroups).isGreaterThan(0L);

        Long seedGroups = jdbc.queryForObject("SELECT COUNT(*) FROM groups WHERE code = 'PLANT-01'", Long.class);
        assertThat(seedGroups).isEqualTo(1L);
    }
}
