package com.plantpulse.account.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GroupKindResponse {
    private String code;
    private String label;
    /** INDUSTRY or ACCOUNT */
    private String source;
    private Long id;
}
