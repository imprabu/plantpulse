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
@Table(name = "custom_field_defs", uniqueConstraints = @UniqueConstraint(columnNames = {"account_id", "entity_type", "key"}))
public class CustomFieldDef {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    /** Owning entity kind, e.g. DEVICE. */
    @Column(name = "entity_type", nullable = false, length = 32)
    private String entityType = "DEVICE";

    @Column(nullable = false, length = 64)
    private String key;

    @Column(nullable = false, length = 128)
    private String label;

    @Column(name = "data_type", nullable = false, length = 16)
    private String dataType;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;

    @Column(nullable = false)
    private boolean required = false;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) createdAt = OffsetDateTime.now();
        if (entityType == null || entityType.isBlank()) entityType = "DEVICE";
        updatedAt = createdAt;
    }

    @PreUpdate
    public void preUpdate() {
        updatedAt = OffsetDateTime.now();
    }
}
