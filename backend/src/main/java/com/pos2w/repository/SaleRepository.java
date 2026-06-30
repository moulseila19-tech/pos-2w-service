package com.pos2w.repository;

import com.pos2w.entity.Sale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SaleRepository extends JpaRepository<Sale, Long> {
    Optional<Sale> findBySaleNumber(String saleNumber);
    Page<Sale> findByLocationId(Long locationId, Pageable pageable);
    List<Sale> findByLocationIdAndSaleDateBetween(Long locationId, LocalDateTime from, LocalDateTime to);
    List<Sale> findBySyncStatus(String syncStatus);

    @Query("SELECT COALESCE(SUM(s.totalAmount), 0) FROM Sale s " +
           "WHERE s.location.id = :locationId AND s.saleDate BETWEEN :from AND :to AND s.status = 'COMPLETED'")
    BigDecimal sumTotalByLocationAndDateRange(@Param("locationId") Long locationId,
                                              @Param("from") LocalDateTime from,
                                              @Param("to") LocalDateTime to);

    @Query("""
        SELECT si.product.id, si.product.name,
               SUM(si.quantity), SUM(si.lineTotal)
        FROM SaleItem si
        JOIN si.sale s
        WHERE s.location.id = :locationId
          AND s.saleDate BETWEEN :start AND :end
          AND s.status = 'COMPLETED'
        GROUP BY si.product.id, si.product.name
        ORDER BY SUM(si.lineTotal) DESC
        """)
    List<Object[]> findTopProductsByLocationAndDateRange(
            @Param("locationId") Long locationId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            Pageable pageable);

    @Query("""
        SELECT s.user.id, s.user.fullName,
               COUNT(s.id), SUM(s.totalAmount)
        FROM Sale s
        WHERE s.location.id = :locationId
          AND s.saleDate BETWEEN :start AND :end
          AND s.status = 'COMPLETED'
        GROUP BY s.user.id, s.user.fullName
        ORDER BY SUM(s.totalAmount) DESC
        """)
    List<Object[]> findRevenueByStaffAndDateRange(
            @Param("locationId") Long locationId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end);
}
