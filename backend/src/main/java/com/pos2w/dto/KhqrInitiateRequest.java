package com.pos2w.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class KhqrInitiateRequest {
    private Long saleId;
    private Long orderId;

    @NotBlank
    @Pattern(regexp = "USD|KHR", message = "Currency must be USD or KHR")
    private String currency;

    @NotNull
    @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
    private BigDecimal amount;
}
