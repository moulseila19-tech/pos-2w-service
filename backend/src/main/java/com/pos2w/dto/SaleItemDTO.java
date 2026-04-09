package com.pos2w.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class SaleItemDTO {
    private Long id;

    @NotNull
    private Long productId;

    private String productName;

    @NotNull @Positive
    private Integer quantity;

    @NotNull @PositiveOrZero
    private BigDecimal unitPrice;

    @PositiveOrZero
    private BigDecimal discount = BigDecimal.ZERO;

    private BigDecimal lineTotal;
}
