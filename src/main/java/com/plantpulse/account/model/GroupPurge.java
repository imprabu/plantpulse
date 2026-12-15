package com.plantpulse.account.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

/** Tombstone for a hard-deleted group; group/device rows no longer exist. */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "group_purges")
public class GroupPurge {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "account_id", nullable = false)
    private Long accountId;

    @Column(name = "group_id", nullable = false)
    private Long groupId;

    @Column(name = "group_code", nullable = false, length = 64)
    private String groupCode;

    @Column(name = "archived_at")
    private OffsetDateTime archivedAt;

    @Column(name = "purged_at", nullable = false)
    private OffsetDateTime purgedAt;

    @Column(name = "device_count", nullable = false)
    private int deviceCount;

    @Column(name = "device_codes", columnDefinition = "TEXT")
    private String deviceCodes;
}
