package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.ArrayList;
import java.util.List;

@Data
@Schema(description = "Replace privilege set for a CUSTOM role")
public class ReplaceRolePrivilegesRequest {
    @NotNull
    private List<String> privilegeCodes = new ArrayList<>();
}
