package com.plantpulse.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupPurgeResponse {
    private Long accountId;
    private Long groupId;
    private String groupCode;
    private OffsetDateTime archivedAt;
    private OffsetDateTime purgedAt;
    private int deviceCount;
    private List<String> deviceCodes;
}
