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
public class IntegrationBindingDto {
    @NotBlank
    @Size(max = 64)
    private String groupCode;

    @Size(max = 64)
    private String deviceCode;
}
