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
public class DeviceIoMappingDto {
    private Long id;

    @NotBlank
    @Size(max = 128)
    private String deviceMetricParameter;

    @NotBlank
    @Size(max = 128)
    private String internalKey;

    @NotBlank
    @Size(max = 128)
    private String ingestColumn;

    @Size(max = 64)
    private String unit;

    @Size(max = 32)
    private String dataType;

    private Integer sortOrder;
    private Boolean enabled;
}
