package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Discover response for subdomainless sign-in (no session cookie)")
public class DiscoverSigninResponse {
    private String emailAddress;
    private String continuationToken;
    private List<DiscoverAccountItem> accounts;
}
