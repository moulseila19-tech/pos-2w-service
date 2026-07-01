package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class ProductDTO {
    private Long id;

    @NotBlank
    private String sku;

    private String barcode;

    @NotBlank
    private String name;

    private String description;
    private Long categoryId;
    private String categoryName;

    @NotNull @PositiveOrZero
    private BigDecimal unitPrice;

    @NotNull @PositiveOrZero
    private BigDecimal costPrice;

    private String imageUrl;
    private Boolean isActive;
    private String serviceType;
    private Integer durationMinutes;
    private Boolean isAddOn;
}
