package com.pos2w.service;

import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.SaleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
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
}
