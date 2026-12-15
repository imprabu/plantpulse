package com.plantpulse.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupResponse {
    private Long id;
    private Long accountId;
    private String code;
    private String name;
    private String kind;
    private String address;
    private String description;
    private String timezone;
    /** Archive lifecycle: ACTIVE or ARCHIVED. */
    private String status;
    /** Operational state: ACTIVE or INACTIVE; kept while archived. */
    private String operationalStatus;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;
    /** Set while ARCHIVED. */
    private OffsetDateTime archivedAt;
    /** When the archived group and all its devices are permanently deleted. */
    private OffsetDateTime purgeAt;
    /** Devices archived together with the group (restored with it). */
    private Long archivedDeviceCount;
    /** Devices changed by the last archive/restore call. */
    private Integer affectedDeviceCount;
    /** Active devices; set by the paged list only. */
    private Long deviceCount;
}
