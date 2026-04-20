# KHQR Payment Gateway Integration Design

**Date:** 2026-04-20  
**Project:** POS 2 Ways  
**Author:** Moul Seila  
**Status:** Approved

---

## Overview

Integrate KHQR (Cambodia QR payment standard) via ABA Bank's PayWay API into the POS 2 Ways system. Cashiers can accept KHQR payments in both in-store sales and online orders, with support for USD and KHR currencies.

---

## Requirements

| # | Requirement |
|---|---|
| R1 | KHQR payment available on SalesPage (in-store) and OrdersPage (online) |
| R2 | Support both USD and KHR currencies, selectable at checkout |
| R3 | Backend initiates ABA PayWay transaction and returns QR payload to frontend |
| R4 | Backend polls ABA API every 3 seconds for payment confirmation |
| R5 | On confirmation, push WebSocket event to frontend via `/topic/payment/{paymentId}` |
| R6 | QR auto-expires after 5 minutes — payment marked FAILED, cashier notified |
| R7 | Cashier can manually cancel KHQR payment at any time |
| R8 | KHQR is blocked (disabled) when device is offline |
| R9 | Duplicate initiation on the same sale/order returns existing PENDING **KHQR** payment's QR (other payment methods are ignored) |
| R10 | All ABA API errors are logged to `payments.gateway_response` |

---

## Architecture & Flow

```
Cashier selects KHQR + currency (USD/KHR)
        │
        ▼
Frontend → POST /api/payments/khqr/initiate
        │   { saleId or orderId, currency, amount }
        │
        ▼
KhqrPaymentService
  1. Check for existing PENDING payment for this sale/order (R9)
  2. Call ABA PayWay API → create transaction
  3. Receive: transactionRef + QR string (EMV/KHQR payload)
  4. Save Payment row (status=PENDING, method=KHQR, currency, expiresAt=now+5min)
  5. Schedule polling task (every 3s, cancelled at 5min)
  6. Return { paymentId, qrString, expiresAt }
        │
        ▼
Frontend renders KhqrModal
  - Draws QR from qrString
  - Shows countdown timer
  - Subscribes to /topic/payment/{paymentId} via WebSocket
  - Shows Cancel button
        │
        ▼ (server-side polling loop)
KhqrPollingScheduler checks ABA PayWay transaction status every 3s
  ├── PAID     → Payment=COMPLETED, update Sale/Order status
  │             → push WS event { status: "COMPLETED" }
  │             → frontend closes modal, shows success
  │
  ├── TIMEOUT  → (5min elapsed) Payment=FAILED
  │ (5 min)    → push WS event { status: "EXPIRED" }
  │             → frontend shows "QR expired, please retry"
  │
  └── CANCEL   → cashier clicks Cancel
                → DELETE /api/payments/khqr/{paymentId}/cancel
                → stop polling task, Payment=FAILED
                → WS event { status: "CANCELLED" }
```

---

## Components

### Backend

| Component | Package | Purpose |
|---|---|---|
| `KhqrPaymentController` | `controller` | REST endpoints for initiate, cancel, status |
| `KhqrPaymentService` | `service` | Business logic: create payment, handle ABA responses |
| `KhqrPollingScheduler` | `service` | Manages per-transaction `ScheduledFuture` tasks |
| `AbaPayWayClient` | `service` | HTTP client wrapping ABA PayWay API calls |
| `KhqrPaymentEvent` | `dto` | WebSocket event payload `{ paymentId, status, message }` |
| `KhqrInitiateRequest` | `dto` | Request: `{ saleId?, orderId?, currency, amount }` |
| `KhqrInitiateResponse` | `dto` | Response: `{ paymentId, qrString, expiresAt }` |

### Frontend

| Component | Location | Purpose |
|---|---|---|
| `KhqrModal` | `components/payment/` | QR display, countdown, cancel button, WS subscriber |
| `khqrService.js` | `services/` | Calls initiate and cancel endpoints |
| Currency selector | inline in `SalesPage` / `OrdersPage` | USD/KHR dropdown shown when KHQR selected |

---

## REST API

```
POST   /api/payments/khqr/initiate
       Body: { saleId?, orderId?, currency: "USD"|"KHR", amount }
       Returns: { paymentId, qrString, expiresAt }

DELETE /api/payments/khqr/{paymentId}/cancel
       Returns: 204 No Content

GET    /api/payments/khqr/{paymentId}/status
       Returns: { paymentId, status, message }
       (Fallback if WebSocket is unavailable)
```

---

## Database Changes (V003 migration)

```sql
ALTER TABLE payments ADD COLUMN currency      VARCHAR(3)   DEFAULT 'USD';
ALTER TABLE payments ADD COLUMN qr_expires_at TIMESTAMP;
ALTER TABLE payments ADD COLUMN aba_transaction_id VARCHAR(100);
```

`payment_method` gains new value: `KHQR`

---

## WebSocket Events

Topic: `/topic/payment/{paymentId}`

```json
{
  "paymentId": 123,
  "status": "COMPLETED | EXPIRED | CANCELLED | FAILED",
  "message": "Payment received"
}
```

---

## Error Handling

| Scenario | Behavior |
|---|---|
| ABA API unreachable at initiation | HTTP 503, frontend shows "Payment gateway unavailable" |
| ABA returns error (bad credentials, invalid amount) | HTTP 400 with ABA message, logged to `gateway_response` |
| Polling network failure | Retry up to 3 times, then Payment=FAILED + WS event |
| QR expires (5 min) | Polling task self-cancels, Payment=FAILED, WS EXPIRED event |
| Manual cancel | Polling stops immediately, Payment=FAILED, WS CANCELLED event |
| WS disconnected during payment | Frontend polls `GET /status` every 3s as fallback |
| Device offline + KHQR selected | KHQR option disabled in UI with tooltip "Requires internet" |
| Duplicate initiation | Return existing PENDING payment's QR (no duplicate ABA call) |

---

## Configuration

Add to `application.properties`:

```properties
aba.payway.base-url=https://checkout.payway.com.kh/api/v1  # Confirm with ABA merchant documentation
aba.payway.merchant-id=${ABA_MERCHANT_ID}
aba.payway.api-key=${ABA_API_KEY}
aba.payway.khqr.poll-interval-ms=3000
aba.payway.khqr.expiry-minutes=5
aba.payway.khqr.poll-max-retries=3
```

---

## Testing Strategy

- **Unit tests:** `KhqrPaymentService` with mocked `AbaPayWayClient` — happy path, ABA errors, timeout, duplicate initiation
- **Integration tests:** WireMock stubs for ABA PayWay API — test full initiate → poll → complete/expire flow
- **Manual / sandbox:** Use ABA sandbox merchant credentials; scan generated QR with ABA mobile app to verify end-to-end

---

## Out of Scope

- Webhook-based confirmation (deferred — requires public URL)
- Offline KHQR generation (deferred)
- Refund via ABA PayWay (separate feature)
- Other banks (ACLEDA, Wing) — can be added later following the same pattern
