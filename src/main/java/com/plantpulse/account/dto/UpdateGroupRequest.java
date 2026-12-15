package com.plantpulse.account.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateGroupRequest {
    @Size(max = 255)
    private String name;

    @Size(max = 64)
    private String kind;

    @Size(max = 512)
    private String address;

    private String description;

    @Size(max = 64)
    private String timezone;
}
