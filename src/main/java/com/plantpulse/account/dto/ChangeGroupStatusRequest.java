package com.plantpulse.account.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ChangeGroupStatusRequest {
    /** ACTIVE or INACTIVE. */
    @NotBlank
    private String status;
}
