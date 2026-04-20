# KHQR Payment Gateway Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate ABA PayWay KHQR payments into POS 2 Ways for both in-store sales and online orders, with server-side polling, WebSocket push, USD/KHR currency support, auto-expiry, and offline blocking.

**Architecture:** The backend owns the full KHQR lifecycle — it calls ABA PayWay to create a transaction, stores the QR string and `transactionRef` in the `payments` table, then runs a per-payment scheduled polling task every 3 seconds. On confirmation or expiry, it pushes a WebSocket event to `/topic/payment/{paymentId}`. The frontend renders a `KhqrModal` that subscribes to that topic and reacts accordingly.

**Tech Stack:** Spring Boot 3.2 / Java 17, Spring WebSocket (STOMP), ScheduledExecutorService, RestTemplate, PostgreSQL + Flyway, React 18 + Ant Design 5, @stomp/stompjs, qrcode.react

---

## File Map

### New Backend Files
| File | Purpose |
|---|---|
| `backend/src/main/resources/db/migration/V003__khqr_payment.sql` | Add currency, qr_expires_at, aba_transaction_id, qr_string columns to payments |
| `backend/src/main/java/com/pos2w/dto/KhqrInitiateRequest.java` | REST request body: saleId?, orderId?, currency, amount |
| `backend/src/main/java/com/pos2w/dto/KhqrInitiateResponse.java` | REST response: paymentId, qrString, expiresAt |
| `backend/src/main/java/com/pos2w/dto/KhqrPaymentEvent.java` | WebSocket event: paymentId, status, message |
| `backend/src/main/java/com/pos2w/exception/PaymentGatewayException.java` | Custom exception → HTTP 503 |
| `backend/src/main/java/com/pos2w/service/AbaPayWayClient.java` | HTTP client wrapping ABA PayWay API |
| `backend/src/main/java/com/pos2w/service/KhqrPollingScheduler.java` | Manages per-payment ScheduledFuture tasks |
| `backend/src/main/java/com/pos2w/service/KhqrPaymentService.java` | Business logic: initiate, poll callback, cancel |
| `backend/src/main/java/com/pos2w/controller/KhqrPaymentController.java` | REST: POST /initiate, DELETE /cancel, GET /status |
| `backend/src/test/java/com/pos2w/service/KhqrPaymentServiceTest.java` | Unit tests with Mockito |

### Modified Backend Files
| File | Change |
|---|---|
| `backend/pom.xml` | Add WireMock test dependency |
| `backend/src/main/resources/application.properties` | Add ABA PayWay config properties |
| `backend/src/main/java/com/pos2w/entity/Payment.java` | Add currency, qrExpiresAt, abaTransactionId, qrString fields |
| `backend/src/main/java/com/pos2w/repository/PaymentRepository.java` | Add findPendingKhqrBySaleId / ByOrderId queries |
| `backend/src/main/java/com/pos2w/exception/GlobalExceptionHandler.java` | Handle PaymentGatewayException → 503 |

### New Frontend Files
| File | Purpose |
|---|---|
| `frontend/src/services/khqrService.js` | API calls: initiate, cancel, getStatus |
| `frontend/src/components/payment/KhqrModal.jsx` | QR display, countdown timer, cancel button, WS subscriber |

### Modified Frontend Files
| File | Change |
|---|---|
| `frontend/src/utils/constants.js` | Add KHQR to PAYMENT_METHODS |
| `frontend/src/pages/SalesPage.jsx` | Add currency selector + KhqrModal trigger |
| `frontend/src/pages/OrdersPage.jsx` | Add "Pay with KHQR" action + KhqrModal |

---

## Task 1: Add WireMock dependency + ABA config

**Files:**
- Modify: `backend/pom.xml`
- Modify: `backend/src/main/resources/application.properties`

- [ ] **Step 1: Add WireMock to pom.xml test dependencies**

Open `backend/pom.xml`. Inside `<dependencies>`, after the existing test dependencies, add:

```xml
<!-- WireMock for ABA PayWay API stubbing in tests -->
<dependency>
    <groupId>org.wiremock</groupId>
    <artifactId>wiremock-standalone</artifactId>
    <version>3.3.1</version>
    <scope>test</scope>
</dependency>
```

- [ ] **Step 2: Add ABA PayWay config to application.properties**

Append to `backend/src/main/resources/application.properties`:

```properties
# ABA PayWay KHQR
aba.payway.base-url=https://checkout.payway.com.kh/api/v1
aba.payway.merchant-id=${ABA_MERCHANT_ID:sandbox-merchant-id}
aba.payway.api-key=${ABA_API_KEY:sandbox-api-key}
aba.payway.khqr.poll-interval-ms=3000
aba.payway.khqr.expiry-minutes=5
aba.payway.khqr.poll-max-retries=3
```

- [ ] **Step 3: Commit**

```bash
git add backend/pom.xml backend/src/main/resources/application.properties
git commit -m "chore: add WireMock dep and ABA PayWay config properties"
```

---

## Task 2: Flyway Migration V003

**Files:**
- Create: `backend/src/main/resources/db/migration/V003__khqr_payment.sql`

- [ ] **Step 1: Create the migration file**

Create `backend/src/main/resources/db/migration/V003__khqr_payment.sql` with:

```sql
-- V003: KHQR payment support
ALTER TABLE payments ADD COLUMN currency           VARCHAR(3)   NOT NULL DEFAULT 'USD';
ALTER TABLE payments ADD COLUMN qr_expires_at      TIMESTAMP;
ALTER TABLE payments ADD COLUMN aba_transaction_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN qr_string          TEXT;

CREATE INDEX idx_payments_aba_txn ON payments(aba_transaction_id);
```

- [ ] **Step 2: Verify migration runs**

```bash
cd backend && mvn flyway:info -q
```

Expected: V003 shows as `Pending`.

Start the backend briefly to apply:
```bash
mvn spring-boot:run -q &
sleep 10 && curl -s http://localhost:8080/actuator/health | grep "UP"
kill %1
```

Expected output contains: `"UP"`

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/resources/db/migration/V003__khqr_payment.sql
git commit -m "db: V003 add KHQR columns to payments table"
```

---

## Task 3: Update Payment Entity

**Files:**
- Modify: `backend/src/main/java/com/pos2w/entity/Payment.java`

- [ ] **Step 1: Add KHQR fields to Payment entity**

In `Payment.java`, after the `createdAt` field (line 45), add:

```java
    @Column(length = 3)
    private String currency = "USD";

    @Column
    private LocalDateTime qrExpiresAt;

    @Column(length = 100)
    private String abaTransactionId;

    @Column(columnDefinition = "TEXT")
    private String qrString;
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/main/java/com/pos2w/entity/Payment.java
git commit -m "feat: add currency, qrExpiresAt, abaTransactionId, qrString to Payment entity"
```

---

## Task 4: Create DTOs and Custom Exception

**Files:**
- Create: `backend/src/main/java/com/pos2w/dto/KhqrInitiateRequest.java`
- Create: `backend/src/main/java/com/pos2w/dto/KhqrInitiateResponse.java`
- Create: `backend/src/main/java/com/pos2w/dto/KhqrPaymentEvent.java`
- Create: `backend/src/main/java/com/pos2w/exception/PaymentGatewayException.java`
- Modify: `backend/src/main/java/com/pos2w/exception/GlobalExceptionHandler.java`

- [ ] **Step 1: Create KhqrInitiateRequest.java**

```java
package com.pos2w.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class KhqrInitiateRequest {

    private Long saleId;
    private Long orderId;

    @NotBlank
    @Pattern(regexp = "USD|KHR", message = "Currency must be USD or KHR")
    private String currency;

    @NotNull
    @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
    private BigDecimal amount;
}
```

- [ ] **Step 2: Create KhqrInitiateResponse.java**

```java
package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@AllArgsConstructor
public class KhqrInitiateResponse {
    private Long paymentId;
    private String qrString;
    private LocalDateTime expiresAt;
}
```

- [ ] **Step 3: Create KhqrPaymentEvent.java**

```java
package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class KhqrPaymentEvent {
    private Long paymentId;
    private String status;   // COMPLETED, EXPIRED, CANCELLED, FAILED
    private String message;
}
```

- [ ] **Step 4: Create PaymentGatewayException.java**

```java
package com.pos2w.exception;

public class PaymentGatewayException extends RuntimeException {
    public PaymentGatewayException(String message) {
        super(message);
    }

    public PaymentGatewayException(String message, Throwable cause) {
        super(message, cause);
    }
}
```

- [ ] **Step 5: Add handler for PaymentGatewayException in GlobalExceptionHandler.java**

In `GlobalExceptionHandler.java`, after the `handleIllegalArgument` method (around line 44), add:

```java
    @ExceptionHandler(PaymentGatewayException.class)
    public ResponseEntity<Map<String, Object>> handlePaymentGateway(PaymentGatewayException ex) {
        log.error("Payment gateway error: {}", ex.getMessage());
        return error(HttpStatus.SERVICE_UNAVAILABLE, ex.getMessage());
    }
```

Also add the import at the top of the file:
```java
import com.pos2w.exception.PaymentGatewayException;
```

- [ ] **Step 6: Commit**

```bash
git add backend/src/main/java/com/pos2w/dto/KhqrInitiateRequest.java \
        backend/src/main/java/com/pos2w/dto/KhqrInitiateResponse.java \
        backend/src/main/java/com/pos2w/dto/KhqrPaymentEvent.java \
        backend/src/main/java/com/pos2w/exception/PaymentGatewayException.java \
        backend/src/main/java/com/pos2w/exception/GlobalExceptionHandler.java
git commit -m "feat: add KHQR DTOs and PaymentGatewayException"
```

---

## Task 5: Update PaymentRepository

**Files:**
- Modify: `backend/src/main/java/com/pos2w/repository/PaymentRepository.java`

- [ ] **Step 1: Add KHQR-specific queries**

Replace the entire content of `PaymentRepository.java` with:

```java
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
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/main/java/com/pos2w/repository/PaymentRepository.java
git commit -m "feat: add KHQR pending payment queries to PaymentRepository"
```

---

## Task 6: Create AbaPayWayClient

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/AbaPayWayClient.java`

> **Note:** The exact ABA PayWay endpoint URLs, request/response format, and HMAC signing algorithm must be confirmed from your ABA merchant documentation and sandbox credentials. This implementation follows ABA PayWay's documented pattern — adjust field names if your sandbox docs differ.

- [ ] **Step 1: Create AbaPayWayClient.java**

```java
package com.pos2w.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pos2w.exception.PaymentGatewayException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;

@Slf4j
@Component
public class AbaPayWayClient {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final String baseUrl;
    private final String merchantId;
    private final String apiKey;

    public AbaPayWayClient(
            @Value("${aba.payway.base-url}") String baseUrl,
            @Value("${aba.payway.merchant-id}") String merchantId,
            @Value("${aba.payway.api-key}") String apiKey) {
        this.restTemplate = new RestTemplate();
        this.objectMapper = new ObjectMapper();
        this.baseUrl = baseUrl;
        this.merchantId = merchantId;
        this.apiKey = apiKey;
    }

    /**
     * Creates a KHQR transaction with ABA PayWay.
     * @return AbaTransactionResult containing transactionId and qrString
     */
    public AbaTransactionResult createTransaction(String txnId, BigDecimal amount, String currency, String description) {
        String hash = computeHash(merchantId + txnId + amount.toPlainString() + currency + apiKey);

        Map<String, Object> body = Map.of(
                "merchant_id", merchantId,
                "transaction_id", txnId,
                "amount", amount.toPlainString(),
                "currency", currency,
                "description", description,
                "payment_option", "abaqr",
                "hash", hash
        );

        try {
            ResponseEntity<String> response = restTemplate.postForEntity(
                    baseUrl + "/transaction/create",
                    new HttpEntity<>(body, jsonHeaders()),
                    String.class
            );
            JsonNode root = objectMapper.readTree(response.getBody());
            String statusCode = root.path("status").path("code").asText();
            if (!"00".equals(statusCode)) {
                String msg = root.path("status").path("message").asText("ABA PayWay error");
                throw new PaymentGatewayException("ABA PayWay rejected transaction: " + msg);
            }
            String qrString = root.path("qr_string").asText();
            return new AbaTransactionResult(txnId, qrString);
        } catch (RestClientException e) {
            throw new PaymentGatewayException("ABA PayWay unreachable: " + e.getMessage(), e);
        } catch (PaymentGatewayException e) {
            throw e;
        } catch (Exception e) {
            throw new PaymentGatewayException("Unexpected ABA PayWay error: " + e.getMessage(), e);
        }
    }

    /**
     * Checks the status of a KHQR transaction.
     * @return "PAID", "PENDING", or "FAILED"
     */
    public String checkTransactionStatus(String txnId) {
        try {
            String hash = computeHash(merchantId + txnId + apiKey);
            String url = baseUrl + "/transaction/status?merchant_id=" + merchantId
                    + "&transaction_id=" + txnId + "&hash=" + hash;

            ResponseEntity<String> response = restTemplate.getForEntity(url, String.class);
            JsonNode root = objectMapper.readTree(response.getBody());
            return root.path("transaction").path("status").asText("PENDING");
        } catch (Exception e) {
            log.warn("Failed to check ABA transaction status for {}: {}", txnId, e.getMessage());
            throw new PaymentGatewayException("Failed to check ABA transaction status", e);
        }
    }

    private String computeHash(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(apiKey.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC computation failed", e);
        }
    }

    private HttpHeaders jsonHeaders() {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        return h;
    }

    public record AbaTransactionResult(String transactionId, String qrString) {}
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/AbaPayWayClient.java
git commit -m "feat: add AbaPayWayClient for KHQR transaction create/status"
```

---

## Task 7: Create KhqrPollingScheduler

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/KhqrPollingScheduler.java`

- [ ] **Step 1: Create KhqrPollingScheduler.java**

```java
package com.pos2w.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.concurrent.*;

@Slf4j
@Component
public class KhqrPollingScheduler {

    private final ScheduledExecutorService executor =
            Executors.newScheduledThreadPool(10);

    private final ConcurrentHashMap<Long, ScheduledFuture<?>> activeTasks =
            new ConcurrentHashMap<>();

    /**
     * Schedules a polling task for a KHQR payment.
     * @param paymentId  DB payment ID
     * @param pollTask   Runnable that polls ABA and updates payment state
     * @param intervalMs How often to poll (milliseconds)
     * @param expiryMs   Total time before forceful cancellation (milliseconds)
     */
    public void schedule(Long paymentId, Runnable pollTask, long intervalMs, long expiryMs) {
        ScheduledFuture<?> future = executor.scheduleAtFixedRate(pollTask, intervalMs, intervalMs, TimeUnit.MILLISECONDS);
        activeTasks.put(paymentId, future);

        // Auto-cancel at expiry
        executor.schedule(() -> cancel(paymentId), expiryMs, TimeUnit.MILLISECONDS);
        log.info("KHQR polling started for payment {}", paymentId);
    }

    /**
     * Cancels an active polling task. Safe to call if task already completed.
     */
    public void cancel(Long paymentId) {
        ScheduledFuture<?> future = activeTasks.remove(paymentId);
        if (future != null && !future.isDone()) {
            future.cancel(false);
            log.info("KHQR polling cancelled for payment {}", paymentId);
        }
    }

    public boolean isActive(Long paymentId) {
        ScheduledFuture<?> future = activeTasks.get(paymentId);
        return future != null && !future.isDone();
    }
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/KhqrPollingScheduler.java
git commit -m "feat: add KhqrPollingScheduler for per-payment polling task management"
```

---

## Task 8: Create KhqrPaymentService (TDD)

**Files:**
- Create: `backend/src/test/java/com/pos2w/service/KhqrPaymentServiceTest.java`
- Create: `backend/src/main/java/com/pos2w/service/KhqrPaymentService.java`

- [ ] **Step 1: Write the failing unit tests**

Create `backend/src/test/java/com/pos2w/service/KhqrPaymentServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.KhqrInitiateRequest;
import com.pos2w.dto.KhqrInitiateResponse;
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
                .thenReturn(new AbaPayWayClient.AbaTransactionResult("txn-abc", "00020101..."));
        when(paymentRepository.save(any())).thenReturn(saved);

        KhqrInitiateResponse response = service.initiate(req);

        assertThat(response.getPaymentId()).isEqualTo(10L);
        assertThat(response.getQrString()).isEqualTo("00020101...");
        assertThat(response.getExpiresAt()).isNotNull();
        verify(pollingScheduler).schedule(eq(10L), any(), eq(3000L), anyLong());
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
                argThat(e -> ((com.pos2w.dto.KhqrPaymentEvent) e).getStatus().equals("CANCELLED"))
        );
    }

    @Test
    void handlePollResult_paid_completesPaymentAndPushesWsEvent() {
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
                argThat(e -> ((com.pos2w.dto.KhqrPaymentEvent) e).getStatus().equals("COMPLETED"))
        );
    }

    @Test
    void handlePollResult_abaFails3Times_marksPaymentFailed() {
        Payment payment = new Payment();
        payment.setId(10L);
        payment.setStatus("PENDING");
        payment.setAbaTransactionId("txn-abc");

        when(abaClient.checkTransactionStatus("txn-abc"))
                .thenThrow(new PaymentGatewayException("timeout"));
        when(paymentRepository.findById(10L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any())).thenReturn(payment);

        // Simulate 3 consecutive failures
        service.doPoll(10L);
        service.doPoll(10L);
        service.doPoll(10L);

        assertThat(payment.getStatus()).isEqualTo("FAILED");
        verify(pollingScheduler).cancel(10L);
    }
}
```

- [ ] **Step 2: Run tests — verify they all FAIL**

```bash
cd backend && mvn test -pl . -Dtest=KhqrPaymentServiceTest -q 2>&1 | tail -20
```

Expected: `BUILD FAILURE` — `KhqrPaymentService` does not exist yet.

- [ ] **Step 3: Create KhqrPaymentService.java**

```java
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

    // Track consecutive poll failures per payment
    private final ConcurrentHashMap<Long, AtomicInteger> failureCounts = new ConcurrentHashMap<>();

    @Transactional
    public KhqrInitiateResponse initiate(KhqrInitiateRequest req) {
        // R9: return existing PENDING KHQR payment if one exists
        Optional<Payment> existing = findExistingPending(req);
        if (existing.isPresent()) {
            Payment p = existing.get();
            return new KhqrInitiateResponse(p.getId(), p.getQrString(), p.getQrExpiresAt());
        }

        // Resolve sale or order entity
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

    /** Called by the polling scheduler every pollIntervalMs. */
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
        // PENDING → keep polling; FAILED handled by retry counter above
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
```

- [ ] **Step 4: Run tests — verify they all PASS**

```bash
cd backend && mvn test -pl . -Dtest=KhqrPaymentServiceTest -q 2>&1 | tail -10
```

Expected: `BUILD SUCCESS` and `Tests run: 6, Failures: 0, Errors: 0`

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/KhqrPaymentService.java \
        backend/src/test/java/com/pos2w/service/KhqrPaymentServiceTest.java
git commit -m "feat: add KhqrPaymentService with unit tests (TDD)"
```

---

## Task 9: Create KhqrPaymentController

**Files:**
- Create: `backend/src/main/java/com/pos2w/controller/KhqrPaymentController.java`

- [ ] **Step 1: Create KhqrPaymentController.java**

```java
package com.pos2w.controller;

import com.pos2w.dto.KhqrInitiateRequest;
import com.pos2w.dto.KhqrInitiateResponse;
import com.pos2w.service.KhqrPaymentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/payments/khqr")
@RequiredArgsConstructor
public class KhqrPaymentController {

    private final KhqrPaymentService khqrPaymentService;

    @PostMapping("/initiate")
    public ResponseEntity<KhqrInitiateResponse> initiate(@Valid @RequestBody KhqrInitiateRequest req) {
        return ResponseEntity.ok(khqrPaymentService.initiate(req));
    }

    @DeleteMapping("/{paymentId}/cancel")
    public ResponseEntity<Void> cancel(@PathVariable Long paymentId) {
        khqrPaymentService.cancel(paymentId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{paymentId}/status")
    public ResponseEntity<Map<String, Object>> status(@PathVariable Long paymentId) {
        String status = khqrPaymentService.getStatus(paymentId);
        return ResponseEntity.ok(Map.of("paymentId", paymentId, "status", status));
    }
}
```

- [ ] **Step 2: Verify backend compiles**

```bash
cd backend && mvn compile -q 2>&1 | tail -5
```

Expected: `BUILD SUCCESS`

- [ ] **Step 3: Run all tests**

```bash
cd backend && mvn test -q 2>&1 | tail -10
```

Expected: `BUILD SUCCESS`

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/controller/KhqrPaymentController.java
git commit -m "feat: add KhqrPaymentController (initiate, cancel, status endpoints)"
```

---

## Task 10: Frontend — constants + khqrService

**Files:**
- Modify: `frontend/src/utils/constants.js`
- Create: `frontend/src/services/khqrService.js`

- [ ] **Step 1: Add KHQR to PAYMENT_METHODS in constants.js**

In `frontend/src/utils/constants.js`, replace:

```js
export const PAYMENT_METHODS = {
  CASH: 'Cash',
  CARD_QR: 'Card / QR',
  ONLINE_GATEWAY: 'Online Gateway',
  STORE_CREDIT: 'Store Credit',
}
```

with:

```js
export const PAYMENT_METHODS = {
  CASH: 'Cash',
  CARD_QR: 'Card / QR',
  KHQR: 'KHQR (ABA)',
  ONLINE_GATEWAY: 'Online Gateway',
  STORE_CREDIT: 'Store Credit',
}
```

- [ ] **Step 2: Install qrcode.react**

```bash
cd frontend && npm install qrcode.react
```

- [ ] **Step 3: Create khqrService.js**

```js
import api from './api.js'

export const khqrService = {
  initiate: (data) => api.post('/payments/khqr/initiate', data).then(r => r.data),
  cancel: (paymentId) => api.delete(`/payments/khqr/${paymentId}/cancel`),
  getStatus: (paymentId) => api.get(`/payments/khqr/${paymentId}/status`).then(r => r.data),
}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/utils/constants.js frontend/src/services/khqrService.js frontend/package.json frontend/package-lock.json
git commit -m "feat: add KHQR to payment methods and khqrService"
```

---

## Task 11: Create KhqrModal Component

**Files:**
- Create: `frontend/src/components/payment/KhqrModal.jsx`

- [ ] **Step 1: Create directory and KhqrModal.jsx**

```bash
mkdir -p frontend/src/components/payment
```

Create `frontend/src/components/payment/KhqrModal.jsx`:

```jsx
import React, { useEffect, useRef, useState } from 'react'
import { Modal, Button, Space, Typography, Statistic, Alert, Spin, Tag } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import { useWebSocket } from '../../hooks/useWebSocket.js'
import { khqrService } from '../../services/khqrService.js'

const { Text, Title } = Typography
const { Countdown } = Statistic

export default function KhqrModal({ open, paymentId, qrString, expiresAt, currency, amount, onSuccess, onClose }) {
  const [status, setStatus] = useState('PENDING')
  const [errorMsg, setErrorMsg] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const fallbackRef = useRef(null)

  const topic = paymentId ? `/topic/payment/${paymentId}` : null

  useWebSocket(topic, (event) => {
    if (!event?.status) return
    setStatus(event.status)
    if (event.status === 'COMPLETED') {
      clearFallback()
      onSuccess?.()
    } else if (event.status === 'EXPIRED' || event.status === 'FAILED') {
      clearFallback()
      setErrorMsg('QR code expired. Please try again.')
    } else if (event.status === 'CANCELLED') {
      clearFallback()
    }
  })

  // Fallback polling if WebSocket misses the event
  useEffect(() => {
    if (!open || !paymentId) return
    fallbackRef.current = setInterval(async () => {
      try {
        const { status: s } = await khqrService.getStatus(paymentId)
        if (s === 'COMPLETED') { clearFallback(); onSuccess?.() }
        if (s === 'FAILED') { clearFallback(); setErrorMsg('Payment failed. Please try again.') }
      } catch { /* ignore */ }
    }, 3000)
    return clearFallback
  }, [open, paymentId])

  const clearFallback = () => {
    if (fallbackRef.current) { clearInterval(fallbackRef.current); fallbackRef.current = null }
  }

  const handleCancel = async () => {
    if (!paymentId || cancelling) return
    setCancelling(true)
    try {
      await khqrService.cancel(paymentId)
    } finally {
      setCancelling(false)
      clearFallback()
      onClose?.()
    }
  }

  const handleCountdownFinish = () => {
    setStatus('EXPIRED')
    setErrorMsg('QR code has expired. Please try again.')
    clearFallback()
  }

  const deadline = expiresAt ? new Date(expiresAt).getTime() : null

  return (
    <Modal
      open={open}
      title="Pay with KHQR (ABA)"
      onCancel={handleCancel}
      footer={null}
      centered
      maskClosable={false}
      width={360}
    >
      <Space direction="vertical" style={{ width: '100%', textAlign: 'center' }} size="middle">
        {status === 'PENDING' && (
          <>
            <Text type="secondary">Scan with ABA Mobile to pay</Text>
            <Tag color="blue">{currency} {Number(amount).toFixed(2)}</Tag>
            {qrString ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 16, background: '#fff', borderRadius: 8, border: '1px solid #f0f0f0' }}>
                <QRCodeSVG value={qrString} size={220} />
              </div>
            ) : (
              <Spin size="large" />
            )}
            {deadline && (
              <Countdown
                title="Expires in"
                value={deadline}
                onFinish={handleCountdownFinish}
                format="mm:ss"
              />
            )}
            <Button danger onClick={handleCancel} loading={cancelling} block>
              Cancel Payment
            </Button>
          </>
        )}

        {status === 'COMPLETED' && (
          <Alert message="Payment Received!" type="success" showIcon />
        )}

        {(status === 'EXPIRED' || status === 'FAILED' || status === 'CANCELLED') && errorMsg && (
          <Alert message={errorMsg} type="error" showIcon />
        )}
      </Space>
    </Modal>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/payment/KhqrModal.jsx
git commit -m "feat: add KhqrModal component with QR display, countdown, and WS subscription"
```

---

## Task 12: Integrate KHQR into SalesPage

**Files:**
- Modify: `frontend/src/pages/SalesPage.jsx`

- [ ] **Step 1: Add KHQR state and handlers to SalesPage**

At the top of `SalesPage.jsx`, add imports (after the existing imports):

```js
import { khqrService } from '../services/khqrService.js'
import KhqrModal from '../components/payment/KhqrModal.jsx'
```

Inside the `SalesPage` component, after the existing state declarations (after line 50), add:

```js
const [khqrCurrency, setKhqrCurrency] = useState('USD')
const [khqrModal, setKhqrModal] = useState({ open: false, paymentId: null, qrString: null, expiresAt: null })
```

- [ ] **Step 2: Replace the completeSale function**

Replace the existing `completeSale` function (lines 105–141) with:

```js
const completeSale = async () => {
  if (cart.length === 0) { message.warning('Cart is empty'); return }
  if (paymentMethod === 'CASH' && amountTendered < total) {
    message.warning('Amount tendered is less than total'); return
  }
  if (paymentMethod === 'KHQR' && !isOnline) {
    message.error('KHQR requires an internet connection'); return
  }

  if (paymentMethod === 'KHQR') {
    await initiateKhqrSale()
    return
  }

  setLoading(true)
  const payload = {
    locationId: user.locationId,
    items: cart.map(i => ({
      productId: i.productId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      discount: i.discount || 0,
    })),
    paymentMethod,
    discountAmount: discount,
    amountTendered: paymentMethod === 'CASH' ? amountTendered : total,
  }

  try {
    if (isOnline) {
      const sale = await saleService.create(payload)
      message.success(`Sale ${sale.saleNumber} completed!`)
    } else {
      await queueOperation('SALE', 'CREATE', payload)
      message.success('Sale saved offline. Will sync when online.')
    }
    setCart([])
    setDiscount(0)
    setAmountTendered(0)
  } catch (err) {
    message.error(err.response?.data?.message || 'Failed to complete sale')
  } finally {
    setLoading(false)
  }
}

const initiateKhqrSale = async () => {
  setLoading(true)
  try {
    // Create a pending sale first, then initiate KHQR
    const salePayload = {
      locationId: user.locationId,
      items: cart.map(i => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discount || 0,
      })),
      paymentMethod: 'KHQR',
      discountAmount: discount,
      amountTendered: total,
    }
    const sale = await saleService.create(salePayload)
    const khqr = await khqrService.initiate({
      saleId: sale.id,
      currency: khqrCurrency,
      amount: total,
    })
    setKhqrModal({ open: true, paymentId: khqr.paymentId, qrString: khqr.qrString, expiresAt: khqr.expiresAt })
  } catch (err) {
    message.error(err.response?.data?.message || 'Failed to initiate KHQR payment')
  } finally {
    setLoading(false)
  }
}

const handleKhqrSuccess = () => {
  setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null })
  message.success('KHQR payment received!')
  setCart([])
  setDiscount(0)
  setAmountTendered(0)
}

const handleKhqrClose = () => {
  setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null })
}
```

- [ ] **Step 3: Add currency selector and KhqrModal to the payment panel JSX**

In the payment panel JSX, after the `<Select ... />` for paymentMethod (around line 281), add:

```jsx
{paymentMethod === 'KHQR' && (
  <Row justify="space-between" align="middle">
    <Text>Currency:</Text>
    <Select
      value={khqrCurrency}
      onChange={setKhqrCurrency}
      style={{ width: 130 }}
      options={[
        { value: 'USD', label: 'USD ($)' },
        { value: 'KHR', label: 'KHR (៛)' },
      ]}
    />
  </Row>
)}
```

Before the closing `</Row>` of the outer container (before `</SalesPage>`), add the modal:

```jsx
<KhqrModal
  open={khqrModal.open}
  paymentId={khqrModal.paymentId}
  qrString={khqrModal.qrString}
  expiresAt={khqrModal.expiresAt}
  currency={khqrCurrency}
  amount={total}
  onSuccess={handleKhqrSuccess}
  onClose={handleKhqrClose}
/>
```

Also update the KHQR option in the payment method `<Select>` to be disabled when offline. Find the `<Select>` options and replace with:

```jsx
options={Object.entries(PAYMENT_METHODS).map(([k, v]) => ({
  value: k,
  label: v,
  disabled: k === 'KHQR' && !isOnline,
}))}
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/SalesPage.jsx
git commit -m "feat: integrate KHQR payment into SalesPage with currency selector and KhqrModal"
```

---

## Task 13: Integrate KHQR into OrdersPage

**Files:**
- Modify: `frontend/src/pages/OrdersPage.jsx`

- [ ] **Step 1: Add KHQR state and imports to OrdersPage**

At the top of `OrdersPage.jsx`, add imports after existing ones:

```js
import { khqrService } from '../services/khqrService.js'
import KhqrModal from '../components/payment/KhqrModal.jsx'
import { useSync } from '../context/SyncContext.jsx'
import { Select } from 'antd'
```

Inside `OrdersPage`, after the existing state declarations, add:

```js
const { isOnline } = useSync()
const [khqrCurrency, setKhqrCurrency] = useState('USD')
const [khqrModal, setKhqrModal] = useState({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null })
```

- [ ] **Step 2: Add KHQR handler functions**

After the `updateStatus` function in `OrdersPage`, add:

```js
const initiateKhqrPayment = async (order) => {
  if (!isOnline) { message.error('KHQR requires an internet connection'); return }
  try {
    const khqr = await khqrService.initiate({
      orderId: order.id,
      currency: khqrCurrency,
      amount: order.totalAmount,
    })
    setKhqrModal({ open: true, paymentId: khqr.paymentId, qrString: khqr.qrString, expiresAt: khqr.expiresAt, orderId: order.id })
  } catch (err) {
    message.error(err.response?.data?.message || 'Failed to initiate KHQR payment')
  }
}

const handleKhqrSuccess = () => {
  setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null })
  message.success('KHQR payment received!')
  fetchOrders()
}

const handleKhqrClose = () => {
  setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null })
}
```

- [ ] **Step 3: Add "Pay with KHQR" button to order action column**

In the `columns` array, find the action column (where `updateStatus` is called) and add a KHQR button for PENDING orders. Replace the existing action render with:

```jsx
{
  title: 'Action',
  key: 'action',
  render: (_, record) => (
    <Space>
      <Select
        size="small"
        value={record.status}
        style={{ width: 130 }}
        onChange={(val) => updateStatus(record.id, val)}
        options={Object.entries(ORDER_STATUSES).map(([k, v]) => ({ value: k, label: v }))}
      />
      {record.status === 'PENDING' && (
        <Space>
          <Select
            size="small"
            value={khqrCurrency}
            onChange={setKhqrCurrency}
            style={{ width: 90 }}
            options={[
              { value: 'USD', label: 'USD' },
              { value: 'KHR', label: 'KHR' },
            ]}
          />
          <Button
            size="small"
            type="primary"
            disabled={!isOnline}
            onClick={() => initiateKhqrPayment(record)}
          >
            Pay KHQR
          </Button>
        </Space>
      )}
    </Space>
  ),
}
```

- [ ] **Step 4: Add KhqrModal to OrdersPage return JSX**

Before the closing `</>` or `</Card>` of the return, add:

```jsx
<KhqrModal
  open={khqrModal.open}
  paymentId={khqrModal.paymentId}
  qrString={khqrModal.qrString}
  expiresAt={khqrModal.expiresAt}
  currency={khqrCurrency}
  amount={khqrModal.orderId ? (orders.find(o => o.id === khqrModal.orderId)?.totalAmount ?? 0) : 0}
  onSuccess={handleKhqrSuccess}
  onClose={handleKhqrClose}
/>
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/OrdersPage.jsx
git commit -m "feat: integrate KHQR payment into OrdersPage for PENDING orders"
```

---

## Task 14: R10 — Log ABA Gateway Responses (spec compliance fix)

**Files:**
- Modify: `backend/src/main/java/com/pos2w/service/AbaPayWayClient.java`
- Modify: `backend/src/main/java/com/pos2w/service/KhqrPaymentService.java`

- [ ] **Step 1: Include raw response in AbaTransactionResult**

In `AbaPayWayClient.java`, change the record at the bottom from:

```java
public record AbaTransactionResult(String transactionId, String qrString) {}
```

to:

```java
public record AbaTransactionResult(String transactionId, String qrString, String rawResponse) {}
```

In `createTransaction()`, change the return line from:

```java
return new AbaTransactionResult(txnId, qrString);
```

to:

```java
return new AbaTransactionResult(txnId, qrString, response.getBody());
```

- [ ] **Step 2: Save rawResponse to payment.gatewayResponse in KhqrPaymentService**

In `KhqrPaymentService.initiate()`, after `AbaPayWayClient.AbaTransactionResult result = abaClient.createTransaction(...)`, add:

```java
payment.setGatewayResponse(result.rawResponse());
```

In `KhqrPaymentService.doPoll()`, inside the `catch` block where failures >= maxRetries, before calling `markFailed()`, add:

```java
payment.setGatewayResponse("{\"error\": \"Polling failed after " + failures + " retries: " + e.getMessage() + "\"}");
```

- [ ] **Step 3: Update the test for initiate to verify gatewayResponse is set**

In `KhqrPaymentServiceTest.java`, update `initiate_sale_happyPath_returnsQrResponse`:

Change the mock to return a result with rawResponse:
```java
when(abaClient.createTransaction(anyString(), any(), eq("USD"), anyString()))
        .thenReturn(new AbaPayWayClient.AbaTransactionResult("txn-abc", "00020101...", "{\"status\":{\"code\":\"00\"}}"));
```

Add assertion:
```java
verify(paymentRepository).save(argThat(p -> p.getGatewayResponse() != null));
```

- [ ] **Step 4: Run tests**

```bash
cd backend && mvn test -pl . -Dtest=KhqrPaymentServiceTest -q 2>&1 | tail -10
```

Expected: `BUILD SUCCESS`

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/AbaPayWayClient.java \
        backend/src/main/java/com/pos2w/service/KhqrPaymentService.java \
        backend/src/test/java/com/pos2w/service/KhqrPaymentServiceTest.java
git commit -m "feat: log ABA gateway responses to payments.gateway_response (R10)"
```

---

## Final Verification

- [ ] **Start full stack and smoke test**

```bash
# Terminal 1
cd backend && mvn spring-boot:run

# Terminal 2
cd frontend && npm run dev
```

Open `http://localhost:5173` and verify:
1. SalesPage: Select KHQR → currency selector appears → "Complete Sale" opens KhqrModal
2. SalesPage: Go offline (DevTools → Network → Offline) → KHQR option is disabled
3. OrdersPage: PENDING order shows "Pay KHQR" button
4. KhqrModal: QR renders, countdown ticks, Cancel button works

- [ ] **Run all backend tests**

```bash
cd backend && mvn test -q 2>&1 | tail -10
```

Expected: `BUILD SUCCESS`

- [ ] **Final commit**

```bash
git add -A
git commit -m "feat: KHQR ABA PayWay integration complete (backend + frontend)"
```
