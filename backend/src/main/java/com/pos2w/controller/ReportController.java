package com.pos2w.controller;

import com.pos2w.service.LowStockAlertService;
import com.pos2w.service.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;
    private final LowStockAlertService lowStockAlertService;

    @Value("${app.khr-rate:4100}")
    private int khrRate;

    @GetMapping("/sales")
    public ResponseEntity<Map<String, Object>> getSalesReport(
            @RequestParam Long locationId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getSalesReport(locationId, from, to));
    }

    @GetMapping("/top-products")
    public ResponseEntity<List<Map<String, Object>>> topProducts(
            @RequestParam Long locationId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(reportService.getTopProducts(locationId, from, to, limit));
    }

    @GetMapping("/staff-revenue")
    public ResponseEntity<List<Map<String, Object>>> staffRevenue(
            @RequestParam Long locationId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getStaffRevenue(locationId, from, to));
    }

    @GetMapping("/low-stock")
    public ResponseEntity<List<Map<String, Object>>> lowStock() {
        return ResponseEntity.ok(lowStockAlertService.getLowStockItems());
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> config() {
        return ResponseEntity.ok(Map.of("khrRate", khrRate));
    }
}
