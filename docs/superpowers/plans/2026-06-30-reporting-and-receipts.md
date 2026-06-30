# Reporting & Receipts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add best-seller reports, per-staff revenue reports, preset date periods, dual USD/KHR receipt printing, and low-stock alerts.

**Architecture:** Extend `ReportService` with three new JPQL aggregate queries. Add a print-ready `ReceiptTemplate` React component that computes KHR alongside USD at a configurable rate (stored as `app.khr-rate` in `application-dev.properties`). Low-stock alert uses a scheduled Spring job that finds inventory rows below `reorder_point` — no new table needed.

**Tech Stack:** Spring Boot 3.2 / Java 17 / Lombok / Spring Data JPA, React 18 + Ant Design 5, CSS `@media print`, JUnit 5 + Mockito.

## Global Constraints

- Java package root: `com.pos2w`
- No new Flyway migration required — all data already exists in the schema
- KHR rate: default 4100 KHR per 1 USD; stored in `application-dev.properties` as `app.khr-rate=4100`
- Low-stock alert runs every 30 minutes via `@Scheduled`; logs and pushes to WebSocket topic `/topic/alerts/low-stock`
- Plans 1, 2, 3 are not required before this plan — it is independent

---

## File Map

| Action | File |
|--------|------|
| Modify | `backend/src/main/java/com/pos2w/service/ReportService.java` |
| Modify | `backend/src/main/java/com/pos2w/controller/ReportController.java` |
| Modify | `backend/src/main/java/com/pos2w/repository/SaleRepository.java` |
| Create | `backend/src/main/java/com/pos2w/service/LowStockAlertService.java` |
| Create | `backend/src/test/java/com/pos2w/service/ReportServiceTest.java` |
| Modify | `frontend/src/pages/ReportsPage.jsx` |
| Create | `frontend/src/components/receipt/ReceiptTemplate.jsx` |
| Modify | `backend/src/main/resources/application-dev.properties` |

---

### Task 1: SaleRepository — Add Aggregate Queries

**Files:**
- Modify: `backend/src/main/java/com/pos2w/repository/SaleRepository.java`

**Interfaces:**
- Produces:
  - `SaleRepository.findTopProductsByLocationAndDateRange(locationId, start, end, pageable)` → `List<Object[]>` where each row is `[productId, productName, totalQty, totalRevenue]`
  - `SaleRepository.findRevenueByStaffAndDateRange(locationId, start, end)` → `List<Object[]>` where each row is `[userId, staffName, saleCount, totalRevenue]`

- [ ] **Step 1: Read current SaleRepository**

Read `backend/src/main/java/com/pos2w/repository/SaleRepository.java` to see existing methods.

- [ ] **Step 2: Add top-products and per-staff queries**

In `SaleRepository.java`, add the following after existing methods:

```java
    // [productId, productName, totalQty, totalRevenue] ordered by totalRevenue DESC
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

    // [userId, staffFullName, saleCount, totalRevenue]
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
```

Add the required imports at the top of the interface:

```java
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
```

- [ ] **Step 3: Compile check**

```bash
cd backend && mvn compile -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/repository/SaleRepository.java
git commit -m "feat: add top-products and per-staff aggregate queries to SaleRepository"
```

---

### Task 2: ReportService — Extend with New Report Methods

**Files:**
- Modify: `backend/src/main/java/com/pos2w/service/ReportService.java`
- Create: `backend/src/test/java/com/pos2w/service/ReportServiceTest.java`

**Interfaces:**
- Produces:
  - `ReportService.getTopProducts(Long locationId, LocalDate from, LocalDate to, int limit): List<Map<String,Object>>`
  - `ReportService.getStaffRevenue(Long locationId, LocalDate from, LocalDate to): List<Map<String,Object>>`

- [ ] **Step 1: Write failing tests**

Create `backend/src/test/java/com/pos2w/service/ReportServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.SaleRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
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
        when(saleRepository.findTopProductsByLocationAndDateRange(
                eq(1L), any(LocalDateTime.class), any(LocalDateTime.class), any()))
                .thenReturn(List.of(row));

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
        when(saleRepository.findRevenueByStaffAndDateRange(
                eq(1L), any(LocalDateTime.class), any(LocalDateTime.class)))
                .thenReturn(List.of(row));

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
                .thenReturn(List.of());

        List<Map<String, Object>> result = service.getTopProducts(1L, LocalDate.now(), LocalDate.now(), 10);

        assertThat(result).isEmpty();
    }
}
```

- [ ] **Step 2: Run tests — expect compile failure**

```bash
cd backend && mvn test -Dtest=ReportServiceTest -q 2>&1 | tail -10
```

Expected: Compilation error — `getTopProducts` and `getStaffRevenue` do not exist.

- [ ] **Step 3: Extend ReportService**

Replace the full contents of `backend/src/main/java/com/pos2w/service/ReportService.java`:

```java
package com.pos2w.service;

import com.pos2w.repository.OrderRepository;
import com.pos2w.repository.SaleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final SaleRepository saleRepository;
    private final OrderRepository orderRepository;

    public Map<String, Object> getSalesReport(Long locationId, LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);

        BigDecimal total = saleRepository.sumTotalByLocationAndDateRange(locationId, start, end);
        long count = saleRepository.findByLocationIdAndSaleDateBetween(locationId, start, end).size();

        Map<String, Object> report = new HashMap<>();
        report.put("locationId", locationId);
        report.put("from", from.toString());
        report.put("to", to.toString());
        report.put("totalRevenue", total);
        report.put("transactionCount", count);
        return report;
    }

    public List<Map<String, Object>> getTopProducts(Long locationId, LocalDate from, LocalDate to, int limit) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);
        return saleRepository
                .findTopProductsByLocationAndDateRange(locationId, start, end, PageRequest.of(0, limit))
                .stream()
                .map(row -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("productId", row[0]);
                    m.put("productName", row[1]);
                    m.put("totalQuantity", row[2]);
                    m.put("totalRevenue", row[3]);
                    return m;
                }).toList();
    }

    public List<Map<String, Object>> getStaffRevenue(Long locationId, LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay();
        LocalDateTime end = to.atTime(23, 59, 59);
        return saleRepository
                .findRevenueByStaffAndDateRange(locationId, start, end)
                .stream()
                .map(row -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("userId", row[0]);
                    m.put("staffName", row[1]);
                    m.put("saleCount", row[2]);
                    m.put("totalRevenue", row[3]);
                    return m;
                }).toList();
    }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
cd backend && mvn test -Dtest=ReportServiceTest -q
```

Expected: `Tests run: 3, Failures: 0, Errors: 0`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/ReportService.java \
        backend/src/test/java/com/pos2w/service/ReportServiceTest.java
git commit -m "feat: add top-products and per-staff report methods to ReportService"
```

---

### Task 3: ReportController — New Endpoints

**Files:**
- Modify: `backend/src/main/java/com/pos2w/controller/ReportController.java`

**Interfaces:**
- Produces:
  - `GET /api/v1/reports/top-products?locationId=&from=&to=&limit=10`
  - `GET /api/v1/reports/staff-revenue?locationId=&from=&to=`

- [ ] **Step 1: Read current ReportController**

Read `backend/src/main/java/com/pos2w/controller/ReportController.java` to see existing endpoint structure.

- [ ] **Step 2: Add new endpoints**

Add the following methods to `ReportController`:

```java
    @GetMapping("/top-products")
    public ResponseEntity<List<Map<String, Object>>> topProducts(
            @RequestParam Long locationId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(reportService.getTopProducts(locationId, from, to, limit));
    }

    @GetMapping("/staff-revenue")
    public ResponseEntity<List<Map<String, Object>>> staffRevenue(
            @RequestParam Long locationId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ResponseEntity.ok(reportService.getStaffRevenue(locationId, from, to));
    }
```

Add required imports:

```java
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
```

- [ ] **Step 3: Full test suite**

```bash
cd backend && mvn test -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/controller/ReportController.java
git commit -m "feat: add top-products and staff-revenue endpoints to ReportController"
```

---

### Task 4: Low-Stock Alert Service

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/LowStockAlertService.java`

**Interfaces:**
- Consumes: `InventoryRepository` (already exists), `SimpMessagingTemplate`
- Produces: Scheduled job every 30 min; pushes `List<Map>` to `/topic/alerts/low-stock`; also exposes `GET /api/v1/reports/low-stock`

- [ ] **Step 1: Verify scheduling is enabled**

Check that `Pos2wApplication.java` has `@EnableScheduling`. If not, add it:

```java
@SpringBootApplication
@EnableScheduling
public class Pos2wApplication { ... }
```

- [ ] **Step 2: Check InventoryRepository for low-stock query**

Read `backend/src/main/java/com/pos2w/repository/InventoryRepository.java`. If it does not have a `findLowStock` method, add:

```java
    @Query("""
        SELECT i FROM Inventory i
        WHERE i.quantityOnHand <= i.reorderPoint
          AND i.reorderPoint > 0
        ORDER BY (i.quantityOnHand - i.reorderPoint) ASC
        """)
    List<Inventory> findLowStock();
```

Add the import:
```java
import org.springframework.data.jpa.repository.Query;
```

- [ ] **Step 3: Create LowStockAlertService**

Create `backend/src/main/java/com/pos2w/service/LowStockAlertService.java`:

```java
package com.pos2w.service;

import com.pos2w.entity.Inventory;
import com.pos2w.repository.InventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class LowStockAlertService {

    private final InventoryRepository inventoryRepository;
    private final SimpMessagingTemplate messagingTemplate;

    // @Transactional required: getLowStockItems() accesses lazy-loaded product/location
    @Transactional
    @Scheduled(fixedDelayString = "PT30M")
    public void checkLowStock() {
        List<Map<String, Object>> alerts = getLowStockItems();
        if (!alerts.isEmpty()) {
            log.warn("Low stock alert: {} items below reorder point", alerts.size());
            messagingTemplate.convertAndSend("/topic/alerts/low-stock", alerts);
        }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getLowStockItems() {
        return inventoryRepository.findLowStock().stream().map(this::toAlert).toList();
    }

    private Map<String, Object> toAlert(Inventory inv) {
        Map<String, Object> m = new HashMap<>();
        m.put("productId", inv.getProduct().getId());
        m.put("productName", inv.getProduct().getName());
        m.put("locationId", inv.getLocation().getId());
        m.put("locationName", inv.getLocation().getName());
        m.put("quantityOnHand", inv.getQuantityOnHand());
        m.put("reorderPoint", inv.getReorderPoint());
        m.put("reorderQuantity", inv.getReorderQuantity());
        return m;
    }
}
```

- [ ] **Step 4: Add low-stock endpoint to ReportController**

In `ReportController.java`, inject `LowStockAlertService` and add:

```java
    private final LowStockAlertService lowStockAlertService;

    @GetMapping("/low-stock")
    public ResponseEntity<List<Map<String, Object>>> lowStock() {
        return ResponseEntity.ok(lowStockAlertService.getLowStockItems());
    }
```

- [ ] **Step 5: Full test suite**

```bash
cd backend && mvn test -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/LowStockAlertService.java \
        backend/src/main/java/com/pos2w/repository/InventoryRepository.java \
        backend/src/main/java/com/pos2w/controller/ReportController.java \
        backend/src/main/java/com/pos2w/Pos2wApplication.java
git commit -m "feat: add low-stock alert service with 30-min scheduled check and REST endpoint"
```

---

### Task 5: KHR Rate Config

**Files:**
- Modify: `backend/src/main/resources/application-dev.properties`

- [ ] **Step 1: Add KHR rate property**

In `backend/src/main/resources/application-dev.properties`, add:

```properties
# Exchange rate: 1 USD = N KHR (update daily as needed)
app.khr-rate=4100
```

- [ ] **Step 2: Expose rate via a config endpoint (optional, for receipt template)**

Add this to `ReportController` so the frontend can fetch the live rate without hardcoding:

```java
    @Value("${app.khr-rate:4100}")
    private int khrRate;

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> config() {
        return ResponseEntity.ok(Map.of("khrRate", khrRate));
    }
```

Add `@Value` import: `import org.springframework.beans.factory.annotation.Value;`

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/resources/application-dev.properties \
        backend/src/main/java/com/pos2w/controller/ReportController.java
git commit -m "feat: add KHR exchange rate config and /api/v1/reports/config endpoint"
```

---

### Task 6: Frontend — Receipt Template with Dual USD/KHR

**Files:**
- Create: `frontend/src/components/receipt/ReceiptTemplate.jsx`
- Create: `frontend/src/components/receipt/ReceiptTemplate.css`

**Interfaces:**
- Consumes: `SaleDTO` (from existing `GET /api/v1/sales/{id}`)
- Produces: A print-ready React component; `window.print()` triggered from SalesPage after sale success

- [ ] **Step 1: Create ReceiptTemplate.css**

Create `frontend/src/components/receipt/ReceiptTemplate.css`:

```css
.receipt {
  width: 80mm;
  font-family: 'Courier New', monospace;
  font-size: 12px;
  color: #000;
  padding: 8px;
}

.receipt .shop-name {
  text-align: center;
  font-size: 16px;
  font-weight: bold;
  margin-bottom: 2px;
}

.receipt .shop-sub {
  text-align: center;
  font-size: 11px;
  margin-bottom: 8px;
}

.receipt .divider {
  border-top: 1px dashed #000;
  margin: 4px 0;
}

.receipt .row {
  display: flex;
  justify-content: space-between;
}

.receipt .total-row {
  font-weight: bold;
  font-size: 14px;
  margin-top: 4px;
}

.receipt .khr-row {
  font-size: 11px;
  color: #333;
}

.receipt .footer {
  text-align: center;
  margin-top: 8px;
  font-size: 11px;
}

@media print {
  body * { visibility: hidden; }
  .receipt, .receipt * { visibility: visible; }
  .receipt { position: absolute; left: 0; top: 0; }
  .no-print { display: none !important; }
}
```

- [ ] **Step 2: Create ReceiptTemplate component**

Create `frontend/src/components/receipt/ReceiptTemplate.jsx`:

```jsx
import './ReceiptTemplate.css';
import dayjs from 'dayjs';

const DEFAULT_KHR_RATE = 4100;

export default function ReceiptTemplate({ sale, khrRate = DEFAULT_KHR_RATE, shopName = 'Spa & Wellness' }) {
  if (!sale) return null;

  const totalUsd = parseFloat(sale.totalAmount || 0);
  const totalKhr = Math.round(totalUsd * khrRate);
  const changeUsd = parseFloat(sale.changeAmount || 0);
  const changeKhr = Math.round(changeUsd * khrRate);

  return (
    <div className="receipt" id="receipt-print">
      <div className="shop-name">{shopName}</div>
      <div className="shop-sub">Thank you for your visit!</div>
      <div className="divider" />

      <div className="row">
        <span>Receipt #</span>
        <span>{sale.saleNumber}</span>
      </div>
      <div className="row">
        <span>Date</span>
        <span>{dayjs(sale.saleDate).format('DD/MM/YYYY HH:mm')}</span>
      </div>
      {sale.customerName && (
        <div className="row">
          <span>Customer</span>
          <span>{sale.customerName}</span>
        </div>
      )}
      {sale.cashierName && (
        <div className="row">
          <span>Cashier</span>
          <span>{sale.cashierName}</span>
        </div>
      )}

      <div className="divider" />

      {(sale.items || []).map((item, i) => (
        <div key={i}>
          <div>{item.productName}</div>
          <div className="row">
            <span style={{ paddingLeft: 8 }}>{item.quantity} x ${Number(item.unitPrice).toFixed(2)}</span>
            <span>${Number(item.lineTotal).toFixed(2)}</span>
          </div>
        </div>
      ))}

      <div className="divider" />

      {parseFloat(sale.discountAmount) > 0 && (
        <div className="row">
          <span>Discount</span>
          <span>-${Number(sale.discountAmount).toFixed(2)}</span>
        </div>
      )}

      <div className="row total-row">
        <span>TOTAL</span>
        <span>${totalUsd.toFixed(2)}</span>
      </div>
      <div className="row khr-row">
        <span></span>
        <span>≈ {totalKhr.toLocaleString()} ៛</span>
      </div>

      {parseFloat(sale.amountTendered) > 0 && (
        <>
          <div className="row">
            <span>Paid (USD)</span>
            <span>${Number(sale.amountTendered).toFixed(2)}</span>
          </div>
          <div className="row">
            <span>Change</span>
            <span>${changeUsd.toFixed(2)} / {changeKhr.toLocaleString()} ៛</span>
          </div>
        </>
      )}

      <div className="divider" />
      <div className="footer">
        សូមអរគុណ! / Thank you!<br />
        Please come again
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Add Print button to SalesPage after sale success**

In `frontend/src/pages/SalesPage.jsx`, find where a completed sale is shown (typically a success modal or a sale summary). Import and render the receipt:

```jsx
import ReceiptTemplate from '../components/receipt/ReceiptTemplate';

// Add to state:
const [completedSale, setCompletedSale] = useState(null);
const [khrRate, setKhrRate] = useState(4100);

// Fetch KHR rate on mount:
useEffect(() => {
  const token = localStorage.getItem('accessToken');
  axios.get(`${API}/api/v1/reports/config`, { headers: { Authorization: `Bearer ${token}` } })
    .then(res => setKhrRate(res.data.khrRate || 4100))
    .catch(() => {}); // silently fall back to 4100
}, []);

// After sale POST succeeds, set completedSale:
setCompletedSale(saleResponse.data);

// Add a hidden receipt div and a Print button in JSX:
{completedSale && (
  <div>
    <Button
      className="no-print"
      onClick={() => window.print()}
      style={{ marginBottom: 16 }}
    >
      Print Receipt
    </Button>
    <ReceiptTemplate sale={completedSale} khrRate={khrRate} shopName="Spa & Wellness" />
  </div>
)}
```

- [ ] **Step 4: Manual smoke test**

1. Complete a sale in the POS.
2. Click "Print Receipt".
3. Verify the browser print dialog opens showing the 80mm receipt with both USD and KHR amounts.
4. Verify Khmer text renders (no garbled characters).
5. Verify all line items appear with correct totals.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/receipt/ReceiptTemplate.jsx \
        frontend/src/components/receipt/ReceiptTemplate.css \
        frontend/src/pages/SalesPage.jsx
git commit -m "feat: add dual USD/KHR receipt template with print support"
```

---

### Task 7: Frontend — Enhanced ReportsPage

**Files:**
- Modify: `frontend/src/pages/ReportsPage.jsx`

Add tabs: Sales Summary (existing) | Best Sellers | Staff Revenue | Low Stock.

- [ ] **Step 1: Replace ReportsPage with tabbed version**

Read `frontend/src/pages/ReportsPage.jsx` first to keep any existing logic. Then update it:

```jsx
import { useState } from 'react';
import { Tabs, DatePicker, Button, Table, Typography, Space, Tag, message } from 'antd';
import axios from 'axios';
import dayjs from 'dayjs';

const { RangePicker } = DatePicker;
const { Title } = Typography;
const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';
const LOCATION_ID = 1; // TODO: from auth context

const presets = [
  { label: 'Today', value: [dayjs(), dayjs()] },
  { label: 'This Week', value: [dayjs().startOf('week'), dayjs()] },
  { label: 'This Month', value: [dayjs().startOf('month'), dayjs()] },
  { label: 'Last Month', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
];

function useReport(path, paramBuilder) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const load = async (dates) => {
    setLoading(true);
    const token = localStorage.getItem('accessToken');
    try {
      const res = await axios.get(`${API}${path}`, {
        params: paramBuilder(dates),
        headers: { Authorization: `Bearer ${token}` },
      });
      setData(res.data);
    } catch { message.error('Failed to load report'); }
    finally { setLoading(false); }
  };
  return { data, loading, load };
}

function ReportPanel({ report, children }) {
  const [dates, setDates] = useState([dayjs().startOf('month'), dayjs()]);
  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <RangePicker
          value={dates}
          onChange={setDates}
          presets={presets}
          allowClear={false}
        />
        <Button type="primary" onClick={() => report.load(dates)}>Run</Button>
      </Space>
      {children(report)}
    </div>
  );
}

export default function ReportsPage() {
  const salesReport = useReport('/api/v1/reports/sales', ([from, to]) => ({
    locationId: LOCATION_ID,
    from: from.format('YYYY-MM-DD'),
    to: to.format('YYYY-MM-DD'),
  }));

  const topProducts = useReport('/api/v1/reports/top-products', ([from, to]) => ({
    locationId: LOCATION_ID,
    from: from.format('YYYY-MM-DD'),
    to: to.format('YYYY-MM-DD'),
    limit: 20,
  }));

  const staffRevenue = useReport('/api/v1/reports/staff-revenue', ([from, to]) => ({
    locationId: LOCATION_ID,
    from: from.format('YYYY-MM-DD'),
    to: to.format('YYYY-MM-DD'),
  }));

  const lowStock = useReport('/api/v1/reports/low-stock', () => ({}));

  const salesCols = [
    { title: 'Period', render: (_, r) => `${r.from} → ${r.to}` },
    { title: 'Transactions', dataIndex: 'transactionCount' },
    { title: 'Revenue (USD)', dataIndex: 'totalRevenue', render: v => `$${Number(v || 0).toFixed(2)}` },
  ];

  const productCols = [
    { title: '#', render: (_, __, i) => i + 1, width: 40 },
    { title: 'Service / Product', dataIndex: 'productName' },
    { title: 'Qty Sold', dataIndex: 'totalQuantity' },
    { title: 'Revenue', dataIndex: 'totalRevenue', render: v => `$${Number(v).toFixed(2)}` },
  ];

  const staffCols = [
    { title: 'Staff', dataIndex: 'staffName' },
    { title: 'Sales', dataIndex: 'saleCount' },
    { title: 'Revenue', dataIndex: 'totalRevenue', render: v => `$${Number(v).toFixed(2)}` },
  ];

  const lowStockCols = [
    { title: 'Product', dataIndex: 'productName' },
    { title: 'Location', dataIndex: 'locationName' },
    { title: 'On Hand', dataIndex: 'quantityOnHand',
      render: v => <Tag color="red">{v}</Tag> },
    { title: 'Reorder Point', dataIndex: 'reorderPoint' },
    { title: 'Reorder Qty', dataIndex: 'reorderQuantity' },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Title level={4} style={{ marginBottom: 16 }}>Reports</Title>
      <Tabs defaultActiveKey="sales" items={[
        {
          key: 'sales',
          label: 'Sales Summary',
          children: (
            <ReportPanel report={salesReport}>
              {r => <Table rowKey="from" dataSource={r.data ? [r.data] : []}
                columns={salesCols} loading={r.loading} pagination={false} />}
            </ReportPanel>
          ),
        },
        {
          key: 'top-products',
          label: 'Best Sellers',
          children: (
            <ReportPanel report={topProducts}>
              {r => <Table rowKey="productId" dataSource={r.data || []}
                columns={productCols} loading={r.loading} pagination={false} />}
            </ReportPanel>
          ),
        },
        {
          key: 'staff',
          label: 'Staff Revenue',
          children: (
            <ReportPanel report={staffRevenue}>
              {r => <Table rowKey="userId" dataSource={r.data || []}
                columns={staffCols} loading={r.loading} pagination={false} />}
            </ReportPanel>
          ),
        },
        {
          key: 'low-stock',
          label: 'Low Stock',
          children: (
            <div>
              <Button
                type="primary"
                style={{ marginBottom: 16 }}
                onClick={() => lowStock.load([])}
                loading={lowStock.loading}
              >
                Check Now
              </Button>
              <Table rowKey={(r) => `${r.productId}-${r.locationId}`}
                dataSource={lowStock.data || []}
                columns={lowStockCols}
                pagination={false}
                loading={lowStock.loading} />
            </div>
          ),
        },
      ]} />
    </div>
  );
}
```

- [ ] **Step 2: Manual smoke test**

1. Go to `/reports`.
2. Click "Best Sellers" tab, pick a date range, click Run. Verify table populates.
3. Click "Staff Revenue" tab, same flow.
4. Click "Low Stock" tab, click Check Now. Set a product's `reorder_point` above its stock in DB to verify it shows up:
   ```sql
   UPDATE inventory SET reorder_point = 50 WHERE id = 1;
   ```
5. Click Check Now again — verify the product appears in the Low Stock table.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/ReportsPage.jsx
git commit -m "feat: add Best Sellers, Staff Revenue, Low Stock tabs to ReportsPage"
```
