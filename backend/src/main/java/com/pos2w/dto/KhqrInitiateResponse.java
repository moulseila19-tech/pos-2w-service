package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
public class KhqrInitiateResponse {
    private Long paymentId;
    private String qrString;
    private LocalDateTime expiresAt;
}
