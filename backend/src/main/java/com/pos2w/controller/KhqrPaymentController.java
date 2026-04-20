package com.pos2w.controller;

import com.pos2w.dto.KhqrInitiateRequest;
import com.pos2w.dto.KhqrInitiateResponse;
import com.pos2w.service.KhqrPaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments/khqr")
@RequiredArgsConstructor
public class KhqrPaymentController {

    private final KhqrPaymentService khqrPaymentService;

    @PostMapping("/initiate")
    public ResponseEntity<KhqrInitiateResponse> initiate(@Valid @RequestBody KhqrInitiateRequest req) {
        return ResponseEntity.ok(khqrPaymentService.initiate(req));
    }

    @DeleteMapping("/{paymentId}/cancel")
    public ResponseEntity<Void> cancel(@PathVariable Long paymentId) {
        khqrPaymentService.cancel(paymentId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{paymentId}/status")
    public ResponseEntity<Map<String, Object>> status(@PathVariable Long paymentId) {
        String status = khqrPaymentService.getStatus(paymentId);
        return ResponseEntity.ok(Map.of("paymentId", paymentId, "status", status));
    }
}
