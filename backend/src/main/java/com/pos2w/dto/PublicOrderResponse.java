package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class PublicOrderResponse {
    private Long orderId;
    private String orderNumber;
}
