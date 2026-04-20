package com.pos2w.service;

import com.pos2w.dto.KhqrInitiateRequest;
import com.pos2w.dto.KhqrInitiateResponse;
import com.pos2w.dto.KhqrPaymentEvent;
import com.pos2w.entity.Payment;
import com.pos2w.entity.Sale;
import com.pos2w.exception.PaymentGatewayException;
import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.PaymentRepository;
import com.pos2w.repository.SaleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class KhqrPaymentServiceTest {

    @Mock AbaPayWayClient abaClient;
    @Mock PaymentRepository paymentRepository;
    @Mock SaleRepository saleRepository;
    @Mock OrderRepository orderRepository;
    @Mock KhqrPollingScheduler pollingScheduler;
    @Mock SimpMessagingTemplate messagingTemplate;

    @InjectMocks KhqrPaymentService service;

    @BeforeEach
    void setup() {
        ReflectionTestUtils.setField(service, "pollIntervalMs", 3000L);
        ReflectionTestUtils.setField(service, "expiryMinutes", 5);
        ReflectionTestUtils.setField(service, "maxRetries", 3);
    }

    @Test
    void initiate_sale_happyPath_returnsQrResponse() {
        KhqrInitiateRequest req = new KhqrInitiateRequest();
        req.setSaleId(1L);
        req.setCurrency("USD");
        req.setAmount(new BigDecimal("25.00"));

        Sale sale = new Sale();
        sale.setId(1L);

        Payment saved = new Payment();
        saved.setId(10L);
        saved.setQrString("00020101...");
        saved.setQrExpiresAt(LocalDateTime.now().plusMinutes(5));

        when(saleRepository.findById(1L)).thenReturn(Optional.of(sale));
        when(paymentRepository.findPendingKhqrBySaleId(1L)).thenReturn(Optional.empty());
        when(abaClient.createTransaction(anyString(), any(), eq("USD"), anyString()))
                .thenReturn(new AbaPayWayClient.AbaTransactionResult("txn-abc", "00020101...", "{\"status\":{\"code\":\"00\"}}"));
        when(paymentRepository.save(any())).thenReturn(saved);

        KhqrInitiateResponse response = service.initiate(req);

        assertThat(response.getPaymentId()).isEqualTo(10L);
        assertThat(response.getQrString()).isEqualTo("00020101...");
        assertThat(response.getExpiresAt()).isNotNull();
        verify(pollingScheduler).schedule(eq(10L), any(), eq(3000L), anyLong());
        verify(paymentRepository).save(argThat(p -> p.getGatewayResponse() != null));
    }

    @Test
    void initiate_duplicatePendingKhqr_returnsExistingQr() {
        KhqrInitiateRequest req = new KhqrInitiateRequest();
        req.setSaleId(1L);
        req.setCurrency("USD");
        req.setAmount(new BigDecimal("25.00"));

        Sale sale = new Sale();
        sale.setId(1L);

        Payment existing = new Payment();
        existing.setId(99L);
        existing.setQrString("existing-qr-string");
        existing.setQrExpiresAt(LocalDateTime.now().plusMinutes(3));

        when(saleRepository.findById(1L)).thenReturn(Optional.of(sale));
        when(paymentRepository.findPendingKhqrBySaleId(1L)).thenReturn(Optional.of(existing));

        KhqrInitiateResponse response = service.initiate(req);

        assertThat(response.getPaymentId()).isEqualTo(99L);
        assertThat(response.getQrString()).isEqualTo("existing-qr-string");
        verifyNoInteractions(abaClient);
        verify(pollingScheduler, never()).schedule(any(), any(), anyLong(), anyLong());
    }

    @Test
    void initiate_abaUnavailable_throwsPaymentGatewayException() {
        KhqrInitiateRequest req = new KhqrInitiateRequest();
        req.setSaleId(1L);
        req.setCurrency("USD");
        req.setAmount(new BigDecimal("10.00"));

        Sale sale = new Sale();
        sale.setId(1L);

        when(saleRepository.findById(1L)).thenReturn(Optional.of(sale));
        when(paymentRepository.findPendingKhqrBySaleId(1L)).thenReturn(Optional.empty());
        when(abaClient.createTransaction(anyString(), any(), anyString(), anyString()))
                .thenThrow(new PaymentGatewayException("ABA PayWay unreachable"));

        assertThatThrownBy(() -> service.initiate(req))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("ABA PayWay unreachable");
    }

    @Test
    void cancel_stopsPollingAndMarksPaymentFailed() {
        Payment payment = new Payment();
        payment.setId(10L);
        payment.setStatus("PENDING");

        when(paymentRepository.findById(10L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any())).thenReturn(payment);

        service.cancel(10L);

        verify(pollingScheduler).cancel(10L);
        assertThat(payment.getStatus()).isEqualTo("FAILED");
        verify(messagingTemplate).convertAndSend(
                eq("/topic/payment/10"),
                argThat(e -> ((KhqrPaymentEvent) e).getStatus().equals("CANCELLED"))
        );
    }

    @Test
    void doPoll_paid_completesPaymentAndPushesWsEvent() {
        Payment payment = new Payment();
        payment.setId(10L);
        payment.setStatus("PENDING");
        payment.setAbaTransactionId("txn-abc");

        when(abaClient.checkTransactionStatus("txn-abc")).thenReturn("PAID");
        when(paymentRepository.findById(10L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any())).thenReturn(payment);

        service.doPoll(10L);

        assertThat(payment.getStatus()).isEqualTo("COMPLETED");
        verify(pollingScheduler).cancel(10L);
        verify(messagingTemplate).convertAndSend(
                eq("/topic/payment/10"),
                argThat(e -> ((KhqrPaymentEvent) e).getStatus().equals("COMPLETED"))
        );
    }

    @Test
    void doPoll_abaFails3Times_marksPaymentFailed() {
        Payment payment = new Payment();
        payment.setId(10L);
        payment.setStatus("PENDING");
        payment.setAbaTransactionId("txn-abc");

        when(abaClient.checkTransactionStatus("txn-abc"))
                .thenThrow(new PaymentGatewayException("timeout"));
        when(paymentRepository.findById(10L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any())).thenReturn(payment);

        service.doPoll(10L);
        service.doPoll(10L);
        service.doPoll(10L);

        assertThat(payment.getStatus()).isEqualTo("FAILED");
        verify(pollingScheduler).cancel(10L);
    }
}
