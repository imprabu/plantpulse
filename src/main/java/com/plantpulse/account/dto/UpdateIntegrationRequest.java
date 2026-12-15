package com.plantpulse.account.dto;

import jakarta.validation.Valid;
import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class UpdateIntegrationRequest {
    private String name;
    private String pushMode;
    private Integer intervalSeconds;
    private Map<String, Object> config;

    @Valid
    private List<IntegrationBindingDto> bindings;

    @Valid
    private List<IntegrationParamMapDto> paramMaps;
}
