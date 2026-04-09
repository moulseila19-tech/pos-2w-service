package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class CustomerDTO {
    private Long id;
    private String customerCode;

    @NotBlank
    private String fullName;

    private String email;
    private String phone;
    private String address;
    private Integer loyaltyPoints;
    private BigDecimal storeCredit;
}
