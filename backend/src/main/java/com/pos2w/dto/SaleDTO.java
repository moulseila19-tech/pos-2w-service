package com.pos2w.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class SaleDTO {
    private Long id;
    private String saleNumber;
    private Long customerId;
    private String customerName;
    private Long locationId;
    private String locationName;
    private String cashierName;

    @NotEmpty
    private List<SaleItemDTO> items;

    @NotNull
    private String paymentMethod; // CASH, CARD_QR, ONLINE_GATEWAY, STORE_CREDIT

    private BigDecimal amountTendered;
    private BigDecimal discountAmount = BigDecimal.ZERO;
    private BigDecimal taxAmount = BigDecimal.ZERO;
    private BigDecimal subtotal;
    private BigDecimal totalAmount;
    private BigDecimal changeAmount;
    private String status;
    private LocalDateTime saleDate;
    private Integer loyaltyPointsRedeemed;
}
