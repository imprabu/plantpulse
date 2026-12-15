package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "integrations")
public class Integration {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private IntegrationType type;

    @Enumerated(EnumType.STRING)
    @Column(name = "push_status", nullable = false, length = 32)
    private IntegrationPushStatus pushStatus = IntegrationPushStatus.ACTIVE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private IntegrationLifecycle lifecycle = IntegrationLifecycle.ACTIVE;

    @Enumerated(EnumType.STRING)
    @Column(name = "push_mode", nullable = false, length = 32)
    private IntegrationPushMode pushMode = IntegrationPushMode.ON_EVERY_ACCEPTED;

    @Column(name = "interval_seconds")
    private Integer intervalSeconds;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> config;

    @Column(name = "created_by_user_id")
    private Long createdByUserId;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;

    @Column(name = "halted_at")
    private OffsetDateTime haltedAt;

    @Column(name = "halted_by_user_id")
    private Long haltedByUserId;

    @Column(name = "resumed_at")
    private OffsetDateTime resumedAt;

    @Column(name = "resumed_by_user_id")
    private Long resumedByUserId;

    @Column(name = "last_push_status_summary", length = 512)
    private String lastPushStatusSummary;

    @OneToMany(mappedBy = "integration", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<IntegrationBinding> bindings = new ArrayList<>();

    @OneToMany(mappedBy = "integration", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<IntegrationParamMap> paramMaps = new ArrayList<>();

    @OneToMany(mappedBy = "integration", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<IntegrationSecret> secrets = new ArrayList<>();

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
