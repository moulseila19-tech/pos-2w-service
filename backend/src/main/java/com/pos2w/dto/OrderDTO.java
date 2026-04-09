package com.pos2w.dto;

import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class OrderDTO {
    private Long id;
    private String orderNumber;
    private Long customerId;
    private String customerName;
    private Long locationId;
    private String locationName;
    private String status;

    @NotEmpty
    private List<SaleItemDTO> items;

    private String paymentMethod;
    private BigDecimal subtotal;
    private BigDecimal discountAmount = BigDecimal.ZERO;
    private BigDecimal taxAmount = BigDecimal.ZERO;
    private BigDecimal totalAmount;
    private String notes;
    private LocalDateTime orderDate;
}
