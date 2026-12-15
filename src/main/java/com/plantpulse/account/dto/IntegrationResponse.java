package com.plantpulse.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationResponse {
    private Long id;
    private Long accountId;
    private String name;
    private String type;
    private String pushStatus;
    private String lifecycle;
    private String pushMode;
    private Integer intervalSeconds;
    private Map<String, Object> config;
    private List<IntegrationBindingDto> bindings;
    private List<IntegrationParamMapDto> paramMaps;
    private Map<String, String> secrets;
    private Long createdByUserId;
    private OffsetDateTime createdAt;
    private OffsetDateTime updatedAt;
    private OffsetDateTime haltedAt;
    private Long haltedByUserId;
    private OffsetDateTime resumedAt;
    private Long resumedByUserId;
    private String lastPushStatusSummary;
}
