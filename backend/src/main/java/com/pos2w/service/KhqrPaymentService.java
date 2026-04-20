package com.pos2w.service;

import com.pos2w.dto.KhqrInitiateRequest;
import com.pos2w.dto.KhqrInitiateResponse;
import com.pos2w.dto.KhqrPaymentEvent;
import com.pos2w.entity.Order;
import com.pos2w.entity.Payment;
import com.pos2w.entity.Sale;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.PaymentRepository;
import com.pos2w.repository.SaleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Slf4j
@Service
@RequiredArgsConstructor
public class KhqrPaymentService {

    private final AbaPayWayClient abaClient;
    private final PaymentRepository paymentRepository;
    private final SaleRepository saleRepository;
    private final OrderRepository orderRepository;
    private final KhqrPollingScheduler pollingScheduler;
    private final SimpMessagingTemplate messagingTemplate;

    @Value("${aba.payway.khqr.poll-interval-ms}")
    private long pollIntervalMs;

    @Value("${aba.payway.khqr.expiry-minutes}")
    private int expiryMinutes;

    @Value("${aba.payway.khqr.poll-max-retries}")
    private int maxRetries;

    private final ConcurrentHashMap<Long, AtomicInteger> failureCounts = new ConcurrentHashMap<>();

    @Transactional
    public KhqrInitiateResponse initiate(KhqrInitiateRequest req) {
        // R9: return existing PENDING KHQR payment if one exists (avoids duplicate ABA call)
        Optional<Payment> existing = findExistingPending(req);
        if (existing.isPresent()) {
            Payment p = existing.get();
            return new KhqrInitiateResponse(p.getId(), p.getQrString(), p.getQrExpiresAt());
        }

        Sale sale = null;
        Order order = null;
        String description;
        if (req.getSaleId() != null) {
            sale = saleRepository.findById(req.getSaleId())
                    .orElseThrow(() -> new ResourceNotFoundException("Sale", req.getSaleId()));
            description = "Sale #" + req.getSaleId();
        } else if (req.getOrderId() != null) {
            order = orderRepository.findById(req.getOrderId())
                    .orElseThrow(() -> new ResourceNotFoundException("Order", req.getOrderId()));
            description = "Order #" + req.getOrderId();
        } else {
            throw new IllegalArgumentException("Either saleId or orderId must be provided");
        }

        String txnId = "POS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16).toUpperCase();
        AbaPayWayClient.AbaTransactionResult result = abaClient.createTransaction(
                txnId, req.getAmount(), req.getCurrency(), description);

        LocalDateTime expiresAt = LocalDateTime.now().plusMinutes(expiryMinutes);

        Payment payment = new Payment();
        payment.setSale(sale);
        payment.setOrder(order);
        payment.setPaymentMethod("KHQR");
        payment.setAmount(req.getAmount());
        payment.setCurrency(req.getCurrency());
        payment.setStatus("PENDING");
        payment.setTransactionRef(txnId);
        payment.setAbaTransactionId(result.transactionId());
        payment.setQrString(result.qrString());
        payment.setQrExpiresAt(expiresAt);
        payment.setGatewayResponse(result.rawResponse());
        payment.setSyncStatus("SYNCED");

        Payment saved = paymentRepository.save(payment);
        long expiryMs = (long) expiryMinutes * 60 * 1000;
        pollingScheduler.schedule(saved.getId(), () -> doPoll(saved.getId()), pollIntervalMs, expiryMs);

        return new KhqrInitiateResponse(saved.getId(), saved.getQrString(), saved.getQrExpiresAt());
    }

    @Transactional
    public void cancel(Long paymentId) {
        pollingScheduler.cancel(paymentId);
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));
        if ("PENDING".equals(payment.getStatus())) {
            payment.setStatus("FAILED");
            paymentRepository.save(payment);
        }
        pushEvent(paymentId, "CANCELLED", "Payment cancelled by cashier");
    }

    public String getStatus(Long paymentId) {
        return paymentRepository.findById(paymentId)
                .map(Payment::getStatus)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", paymentId));
    }

    public void doPoll(Long paymentId) {
        Payment payment = paymentRepository.findById(paymentId).orElse(null);
        if (payment == null || !"PENDING".equals(payment.getStatus())) {
            pollingScheduler.cancel(paymentId);
            return;
        }

        String abaStatus;
        try {
            abaStatus = abaClient.checkTransactionStatus(payment.getAbaTransactionId());
            failureCounts.remove(paymentId);
        } catch (Exception e) {
            int failures = failureCounts
                    .computeIfAbsent(paymentId, k -> new AtomicInteger(0))
                    .incrementAndGet();
            log.warn("Poll failure #{} for payment {}: {}", failures, paymentId, e.getMessage());
            if (failures >= maxRetries) {
                failureCounts.remove(paymentId);
                payment.setGatewayResponse("{\"error\": \"Polling failed after " + failures + " retries: " + e.getMessage() + "\"}");
                markFailed(payment, paymentId, "FAILED", "Payment gateway polling failed after retries");
            }
            return;
        }

        if ("PAID".equals(abaStatus)) {
            payment.setStatus("COMPLETED");
            paymentRepository.save(payment);
            pollingScheduler.cancel(paymentId);
            failureCounts.remove(paymentId);
            pushEvent(paymentId, "COMPLETED", "Payment received");
        }
    }

    private void markFailed(Payment payment, Long paymentId, String wsStatus, String msg) {
        payment.setStatus("FAILED");
        paymentRepository.save(payment);
        pollingScheduler.cancel(paymentId);
        pushEvent(paymentId, wsStatus, msg);
    }

    private Optional<Payment> findExistingPending(KhqrInitiateRequest req) {
        if (req.getSaleId() != null) return paymentRepository.findPendingKhqrBySaleId(req.getSaleId());
        if (req.getOrderId() != null) return paymentRepository.findPendingKhqrByOrderId(req.getOrderId());
        return Optional.empty();
    }

    private void pushEvent(Long paymentId, String status, String message) {
        messagingTemplate.convertAndSend(
                "/topic/payment/" + paymentId,
                new KhqrPaymentEvent(paymentId, status, message)
        );
    }
}
