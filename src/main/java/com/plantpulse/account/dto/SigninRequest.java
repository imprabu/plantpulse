package com.plantpulse.account.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Schema(description = "Signin request for current account domain (password or continuationToken)")
public class SigninRequest {

    @Email
    @NotBlank
    @Schema(description = "User's email address for authentication", example = "owner@acme.com")
    private String emailAddress;

    @Schema(description = "User's password (required unless continuationToken is set)", example = "P@ssw0rd123")
    private String password;

    @Schema(description = "Short-lived token from /accounts/signin/discover for tenant-host completion")
    private String continuationToken;
}
