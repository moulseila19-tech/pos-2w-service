package com.pos2w.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class BookingDTO {
    private Long id;
    private String bookingNumber;

    private Long customerId;
    private String customerName;
    private String customerPhone;

    @NotNull
    private Long locationId;
    private String locationName;

    private Long therapistId;
    private String therapistName;

    @NotNull
    private Long productId;
    private String productName;
    private Integer durationMinutes;

    @NotNull
    private LocalDateTime startTime;
    private LocalDateTime endTime;

    private String status;
    private String notes;
    private BigDecimal commissionAmount;

    private LocalDateTime createdAt;
}
