package com.pos2w.dto;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class CustomerPackageDTO {
    private Long id;
    private Long customerId;
    private String customerName;
    private Long packageId;
    private String packageName;
    private Integer sessionsRemaining;
    private LocalDateTime purchasedAt;
    private LocalDateTime expiresAt;
    private String status;
}
