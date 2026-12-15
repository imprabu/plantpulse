package com.plantpulse.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomFieldDefResponse {
    private Long id;
    private String entityType;
    private String key;
    private String label;
    private String dataType;
    private int sortOrder;
    private boolean required;
    private boolean active;
}
