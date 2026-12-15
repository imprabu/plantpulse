package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "devices", uniqueConstraints = @UniqueConstraint(
        name = "uk_devices_group_code_status",
        columnNames = {"group_id", "device_code", "status"}))
public class Device {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id", nullable = false)
    private Group group;

    @Column(name = "device_code", nullable = false, length = 64)
    private String deviceCode;

    @Column(name = "device_type", nullable = false, length = 64)
    private String deviceType;

    @Column(length = 128)
    private String model;

    @Column(length = 128)
    private String serial;

    @Column(name = "parent_device_id")
    private Long parentDeviceId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private DeviceStatus status = DeviceStatus.ACTIVE;

    @Column(name = "archived_at")
    private OffsetDateTime archivedAt;

    /** True when the device was archived by its group's archive, so group restore brings it back. */
    @Column(name = "archived_with_group", nullable = false)
    private boolean archivedWithGroup = false;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) {
            createdAt = OffsetDateTime.now();
        }
        updatedAt = createdAt;
    }

    @PreUpdate
    public void preUpdate() {
        updatedAt = OffsetDateTime.now();
    }
}
