package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

@Data
@Schema(description = "Update CUSTOM role metadata")
public class UpdateCustomRoleRequest {
    private String name;
    private String description;
    private Boolean active;
}
