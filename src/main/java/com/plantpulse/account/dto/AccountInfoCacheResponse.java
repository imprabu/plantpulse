package com.plantpulse.account.dto;

import com.plantpulse.account.model.AccountStatus;
import com.plantpulse.account.model.PlanType;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
@AllArgsConstructor
@Schema(description = "Account-level data that can be cached independently of user context")
public class AccountInfoCacheResponse {
    @Schema(description = "Unique account identifier", example = "12345")
    private Long id;
    @Schema(description = "Account domain used for routing and access", example = "acme-corp.plantpulse.app")
    private String domain;
    @Schema(description = "Subscription plan type for the account", example = "PREMIUM")
    private PlanType plan;
    @Schema(description = "Current status of the account", example = "ACTIVE")
    private AccountStatus status;
    @Schema(description = "Industry type or business category", example = "Software")
    private String industryType;
    @Schema(description = "Company or organization name", example = "Acme Corp")
    private String companyName;
    @Schema(description = "ID of the organization that owns this account", example = "54321")
    private Long organizationId;
    @Schema(description = "Name of the organization", example = "Acme Organization")
    private String organizationName;
    @Schema(description = "Primary domain for the organization", example = "acme.com")
    private String organizationPrimaryDomain;
    @Schema(description = "Product code identifier", example = "CHAT")
    private String productCode;
    @Schema(description = "Human-readable product name", example = "Human Resource Management System")
    private String productName;
}