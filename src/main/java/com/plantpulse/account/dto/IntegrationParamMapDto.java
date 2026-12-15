package com.plantpulse.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationParamMapDto {
    @NotBlank
    @Size(max = 128)
    private String sourceParameter;

    @Size(max = 64)
    private String sourceProfileVersion;

    @NotBlank
    @Size(max = 128)
    private String targetParameter;

    @Size(max = 64)
    private String targetUnit;

    @Size(max = 8)
    private String flagDefault;

    private Boolean enabled;
}
