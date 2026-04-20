package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class KhqrPaymentEvent {
    private Long paymentId;
    private String status;
    private String message;
}
