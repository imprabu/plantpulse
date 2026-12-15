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
public class DeviceResponse {
    private Long id;
    private Long accountId;
    private Long groupId;
    private String groupCode;
    private String deviceCode;
    private String deviceType;
    private String model;
    private String serial;
    private Long parentDeviceId;
    private String status;
    private OffsetDateTime archivedAt;
    private Boolean archivedWithGroup;
    private java.util.Map<String, Object> customFields;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;

    /** Set on restore when the parent group was also restored. */
    private Boolean parentGroupRestored;
    /** Devices restored with the parent group (when parentGroupRestored). */
    private Integer affectedDeviceCount;
}
