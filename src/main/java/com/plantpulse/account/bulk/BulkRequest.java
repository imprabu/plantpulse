package com.plantpulse.account.bulk;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class BulkRequest {
    /** e.g. GROUP */
    @NotBlank
    private String entityType;
    /** e.g. ARCHIVE, MODIFY */
    @NotBlank
    private String action;
    @NotEmpty
    private List<Long> ids;
    /** Action-specific input, validated by the handler. */
    private Map<String, Object> payload;
}
