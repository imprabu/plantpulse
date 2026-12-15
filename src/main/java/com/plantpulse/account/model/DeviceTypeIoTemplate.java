package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "device_type_io_templates",
        uniqueConstraints = @UniqueConstraint(columnNames = {"device_type", "device_metric_parameter"}))
public class DeviceTypeIoTemplate {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "device_type", nullable = false, length = 64)
    private String deviceType;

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
}
