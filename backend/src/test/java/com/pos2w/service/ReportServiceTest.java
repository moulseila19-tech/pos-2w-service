package com.pos2w.service;

import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.SaleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {

    @Mock SaleRepository saleRepository;
    @Mock OrderRepository orderRepository;

    @InjectMocks ReportService service;

    @Test
    void getTopProducts_mapsResultsCorrectly() {
        Object[] row = new Object[]{1L, "Swedish Massage", 15L, new BigDecimal("450.00")};
        List<Object[]> rows = new ArrayList<>();
        rows.add(row);
        when(saleRepository.findTopProductsByLocationAndDateRange(
                eq(1L), any(LocalDateTime.class), any(LocalDateTime.class), any()))
                .thenReturn(rows);

        List<Map<String, Object>> result = service.getTopProducts(1L, LocalDate.now().minusDays(7), LocalDate.now(), 10);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).get("productId")).isEqualTo(1L);
        assertThat(result.get(0).get("productName")).isEqualTo("Swedish Massage");
        assertThat(result.get(0).get("totalQuantity")).isEqualTo(15L);
        assertThat(result.get(0).get("totalRevenue")).isEqualTo(new BigDecimal("450.00"));
    }

    @Test
    void getStaffRevenue_mapsResultsCorrectly() {
        Object[] row = new Object[]{2L, "Srey Mao", 8L, new BigDecimal("320.00")};
        List<Object[]> rows = new ArrayList<>();
        rows.add(row);
        when(saleRepository.findRevenueByStaffAndDateRange(
                eq(1L), any(LocalDateTime.class), any(LocalDateTime.class)))
                .thenReturn(rows);

        List<Map<String, Object>> result = service.getStaffRevenue(1L, LocalDate.now().minusDays(7), LocalDate.now());

        assertThat(result).hasSize(1);
        assertThat(result.get(0).get("userId")).isEqualTo(2L);
        assertThat(result.get(0).get("staffName")).isEqualTo("Srey Mao");
        assertThat(result.get(0).get("saleCount")).isEqualTo(8L);
        assertThat(result.get(0).get("totalRevenue")).isEqualTo(new BigDecimal("320.00"));
    }

    @Test
    void getTopProducts_emptyResult_returnsEmptyList() {
        when(saleRepository.findTopProductsByLocationAndDateRange(any(), any(), any(), any()))
                .thenReturn(new ArrayList<>());

        List<Map<String, Object>> result = service.getTopProducts(1L, LocalDate.now(), LocalDate.now(), 10);

        assertThat(result).isEmpty();
    }
}
