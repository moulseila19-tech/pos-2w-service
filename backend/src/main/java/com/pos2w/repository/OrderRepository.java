package com.pos2w.repository;

import com.pos2w.entity.Order;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {
    Optional<Order> findByOrderNumber(String orderNumber);
    Page<Order> findByLocationId(Long locationId, Pageable pageable);
    Page<Order> findByCustomerId(Long customerId, Pageable pageable);
    List<Order> findByLocationIdAndOrderDateBetween(Long locationId, LocalDateTime from, LocalDateTime to);
    List<Order> findBySyncStatus(String syncStatus);
}
