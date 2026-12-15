package com.plantpulse.account.dto;

import lombok.Data;

@Data
public class UpdateCustomFieldRequest {
    private String label;
    private Integer sortOrder;
    private Boolean required;
    private Boolean active;
}
