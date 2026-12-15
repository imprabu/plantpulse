package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
@Schema(description = "Create outbound integration metadata")
public class CreateIntegrationRequest {
    @NotBlank
    @Size(max = 255)
    private String name;

    @NotBlank
    @Schema(example = "CUSTOM_REST", allowableValues = {"CUSTOM_REST", "PCB_ODAMS"})
    private String type;

    @Schema(example = "ON_EVERY_ACCEPTED")
    private String pushMode;

    private Integer intervalSeconds;

    private Map<String, Object> config;

    @Valid
    private List<IntegrationBindingDto> bindings;

    @Valid
    private List<IntegrationParamMapDto> paramMaps;

    @Schema(description = "Optional secrets at create time (write-only)")
    private Map<String, String> secrets;
}
