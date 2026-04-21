package com.pos2w.controller;

import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.service.PublicOrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class PublicOrderController {

    private final PublicOrderService publicOrderService;

    @PostMapping("/public")
    public ResponseEntity<PublicOrderResponse> createPublicOrder(
            @Valid @RequestBody PublicOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(publicOrderService.createOrder(request));
    }
}
