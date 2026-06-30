package com.pos2w.repository;

import com.pos2w.entity.Inventory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InventoryRepository extends JpaRepository<Inventory, Long> {
    Optional<Inventory> findByProductIdAndLocationId(Long productId, Long locationId);
    List<Inventory> findByLocationId(Long locationId);
    @org.springframework.data.jpa.repository.Query(
        "SELECT i FROM Inventory i WHERE i.location.id = :locationId AND i.quantityOnHand <= i.reorderPoint")
    List<Inventory> findLowStockByLocation(@org.springframework.data.repository.query.Param("locationId") Long locationId);

    @org.springframework.data.jpa.repository.Query("""
        SELECT i FROM Inventory i
        WHERE i.quantityOnHand <= i.reorderPoint
          AND i.reorderPoint > 0
        ORDER BY (i.quantityOnHand - i.reorderPoint) ASC
        """)
    List<Inventory> findLowStock();
}
