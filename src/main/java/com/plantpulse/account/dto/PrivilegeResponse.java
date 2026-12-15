package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Privilege catalog entry")
public class PrivilegeResponse {
    private Long id;
    private String code;
    private String name;
    private String description;
    private String category;
}
