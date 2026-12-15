package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Group access scope for the session user")
public class GroupScopeDto {
    @Schema(description = "ALL_GROUPS or SELECTED", example = "ALL_GROUPS")
    private String mode;

    @Builder.Default
    @Schema(description = "Group IDs when mode is SELECTED")
    private List<Long> groupIds = new ArrayList<>();

    @Builder.Default
    @Schema(description = "Group codes when mode is SELECTED")
    private List<String> groupCodes = new ArrayList<>();
}
