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
@Schema(description = "Account membership discovered for base-host sign-in")
public class DiscoverAccountItem {
    private Long accountId;
    private String companyName;
    private String accountDomain;
    private String roleCode;
}
