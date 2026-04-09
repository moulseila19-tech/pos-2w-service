package com.pos2w.repository;

import com.pos2w.entity.Sale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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
}
