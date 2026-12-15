package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "integration_param_maps")
public class IntegrationParamMap {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "integration_id", nullable = false)
    private Integration integration;

    @Column(name = "source_parameter", nullable = false, length = 128)
    private String sourceParameter;

    @Column(name = "source_profile_version", length = 64)
    private String sourceProfileVersion;

    @Column(name = "target_parameter", nullable = false, length = 128)
    private String targetParameter;

    @Column(name = "target_unit", length = 64)
    private String targetUnit;

    @Column(name = "flag_default", length = 8)
    private String flagDefault = "U";

    @Column(nullable = false)
    private boolean enabled = true;
}
