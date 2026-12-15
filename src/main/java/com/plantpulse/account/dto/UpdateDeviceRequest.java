package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

@Data
@Schema(description = "Update device metadata")
public class UpdateDeviceRequest {
    @Schema(example = "UV500")
    private String model;

    @Schema(example = "SN-12345")
    private String serial;

    @Schema(example = "ACTIVE")
    private String status;

    private Long parentDeviceId;

    private java.util.Map<String, Object> customFields;
}
