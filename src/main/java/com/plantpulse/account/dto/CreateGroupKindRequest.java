package com.plantpulse.account.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateGroupKindRequest {
    @NotBlank
    @Size(max = 64)
    @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9_-]*$")
    private String code;

    @NotBlank
    @Size(max = 128)
    private String label;
}
