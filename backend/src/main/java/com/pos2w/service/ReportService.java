package com.pos2w.service;

import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.SaleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final SaleRepository saleRepository;
    private final OrderRepository orderRepository;

    public Map<String, Object> getSalesReport(Long locationId, LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);

        BigDecimal total = saleRepository.sumTotalByLocationAndDateRange(locationId, start, end);
        long count = saleRepository.findByLocationIdAndSaleDateBetween(locationId, start, end).size();

        Map<String, Object> report = new HashMap<>();
        report.put("locationId", locationId);
        report.put("from", from.toString());
        report.put("to", to.toString());
        report.put("totalRevenue", total);
        report.put("transactionCount", count);
        return report;
    }

    public List<Map<String, Object>> getTopProducts(Long locationId, LocalDate from, LocalDate to, int limit) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);
        return saleRepository
                .findTopProductsByLocationAndDateRange(locationId, start, end, PageRequest.of(0, limit))
                .stream()
                .map(row -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("productId", row[0]);
                    m.put("productName", row[1]);
                    m.put("totalQuantity", row[2]);
                    m.put("totalRevenue", row[3]);
                    return m;
                }).toList();
    }

    public List<Map<String, Object>> getStaffRevenue(Long locationId, LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);
        return saleRepository
                .findRevenueByStaffAndDateRange(locationId, start, end)
                .stream()
                .map(row -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("userId", row[0]);
                    m.put("staffName", row[1]);
                    m.put("saleCount", row[2]);
                    m.put("totalRevenue", row[3]);
                    return m;
                }).toList();
    }
}
