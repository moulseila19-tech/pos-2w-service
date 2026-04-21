package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

import java.util.List;

@Data
public class PublicOrderRequest {
    @NotBlank
    private String customerName;

    @NotBlank
    @Pattern(regexp = "^[0-9+\\- ]{6,20}$", message = "Invalid phone number")
    private String customerPhone;

    @NotBlank
    private String fulfillmentType; // PICKUP or DELIVERY

    private String deliveryAddress; // required when fulfillmentType = DELIVERY

    @NotBlank
    private String paymentMethod; // KHQR or PAY_IN_STORE

    @NotEmpty
    private List<PublicOrderItemRequest> items;
}
