package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class ServicePackageDTO {
    private Long id;

    @NotBlank
    private String name;

    private String description;

    @NotNull @Positive
    private Integer sessionsIncluded;

    private Integer bonusSessions = 0;

    @NotNull @Positive
    private BigDecimal price;

    private Integer validityDays;
    private Boolean isActive;
}
