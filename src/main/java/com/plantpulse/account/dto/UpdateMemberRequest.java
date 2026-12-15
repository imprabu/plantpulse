package com.plantpulse.account.dto;

import com.plantpulse.account.model.MembershipStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import java.util.List;

@Data
@Schema(description = "Update member role, status, and/or group scope")
public class UpdateMemberRequest {
    @Schema(description = "Role ID to assign to the member (optional)", example = "1")
    private Long roleId;

    @Schema(description = "New status to set for the member (optional)", example = "ACTIVE")
    private MembershipStatus status;

    @Schema(description = "ALL_GROUPS or SELECTED")
    private String groupScopeMode;

    @Schema(description = "Group IDs when mode is SELECTED")
    private List<Long> groupIds;
}
