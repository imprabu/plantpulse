package com.plantpulse.account.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.Map;

@Data
public class PutIntegrationSecretsRequest {
    @NotEmpty
    private Map<String, String> secrets;
}
