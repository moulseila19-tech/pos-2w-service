package com.pos2w.repository;

import com.pos2w.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    List<Payment> findBySaleId(Long saleId);

    List<Payment> findByOrderId(Long orderId);

    @Query("SELECT p FROM Payment p WHERE p.sale.id = :saleId AND p.paymentMethod = 'KHQR' AND p.status = 'PENDING'")
    Optional<Payment> findPendingKhqrBySaleId(@Param("saleId") Long saleId);

    @Query("SELECT p FROM Payment p WHERE p.order.id = :orderId AND p.paymentMethod = 'KHQR' AND p.status = 'PENDING'")
    Optional<Payment> findPendingKhqrByOrderId(@Param("orderId") Long orderId);
}
