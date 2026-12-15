package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "device_io_mappings",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = {"device_id", "device_metric_parameter"}),
                @UniqueConstraint(columnNames = {"device_id", "internal_key"})
        })
public class DeviceIoMapping {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** FK column remains {@code device_id} (not renamed with custom-field entity_id). */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "device_id", nullable = false)
    private Device device;

    @Column(name = "device_metric_parameter", nullable = false, length = 128)
    private String deviceMetricParameter;

    @Column(name = "internal_key", nullable = false, length = 128)
    private String internalKey;

    @Column(name = "ingest_column", nullable = false, length = 128)
    private String ingestColumn;

    @Column(length = 64)
    private String unit;

    @Column(name = "data_type", length = 32)
    private String dataType = "float";

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Column(nullable = false)
    private boolean enabled = true;
}
