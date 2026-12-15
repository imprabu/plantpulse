package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
@Schema(description = "Register a device under a group")
public class CreateDeviceRequest {
    @NotBlank
    @Size(max = 64)
    @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9_-]*$", message = "deviceCode must be alphanumeric with _ or -")
    @Schema(example = "UV500-01", requiredMode = Schema.RequiredMode.REQUIRED)
    private String deviceCode;

    @NotBlank
    @Size(max = 64)
    @Schema(example = "HORIBA_STP", requiredMode = Schema.RequiredMode.REQUIRED)
    private String deviceType;

    @Size(max = 128)
    @Schema(example = "UV500")
    private String model;

    @Size(max = 128)
    @Schema(example = "SN-12345")
    private String serial;

    @Schema(description = "Optional parent device id (e.g. gateway)")
    private Long parentDeviceId;

    @Schema(description = "Account-specific custom field values keyed by field key")
    private java.util.Map<String, Object> customFields;
}
