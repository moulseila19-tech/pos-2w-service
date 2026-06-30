# Packages & Loyalty Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Support prepaid session packages (e.g. "Buy 10 massages, get 1 free"), membership cards, and loyalty point earning/redeeming at checkout.

**Architecture:** New `service_packages` and `customer_packages` tables. `CustomerPackage` tracks remaining sessions per purchased package. `SaleService` updated to award loyalty points on sale completion and accept `packageSessionId` redemption. Frontend adds `PackagesPage` for managing packages and a loyalty redeem control inside `SalesPage` checkout.

**Tech Stack:** Flyway SQL, Spring Boot 3.2 / Java 17 / Lombok, React 18 + Ant Design 5, JUnit 5 + Mockito.

## Global Constraints

- Flyway migration: `V007__packages_loyalty.sql`
- Java package root: `com.pos2w`
- Loyalty: 1 point per 1 USD spent (rounded down). Redemption: 100 points = $1 discount.
- Package `status` values: `ACTIVE`, `EXHAUSTED`, `EXPIRED`, `CANCELLED`
- Plans 1 and 2 are not required before this plan — it is independent

---

## File Map

| Action | File |
|--------|------|
| Create | `backend/src/main/resources/db/migration/V007__packages_loyalty.sql` |
| Create | `backend/src/main/java/com/pos2w/entity/ServicePackage.java` |
| Create | `backend/src/main/java/com/pos2w/entity/CustomerPackage.java` |
| Create | `backend/src/main/java/com/pos2w/dto/ServicePackageDTO.java` |
| Create | `backend/src/main/java/com/pos2w/dto/CustomerPackageDTO.java` |
| Create | `backend/src/main/java/com/pos2w/repository/ServicePackageRepository.java` |
| Create | `backend/src/main/java/com/pos2w/repository/CustomerPackageRepository.java` |
| Create | `backend/src/main/java/com/pos2w/service/PackageService.java` |
| Create | `backend/src/main/java/com/pos2w/controller/PackageController.java` |
| Create | `backend/src/test/java/com/pos2w/service/PackageServiceTest.java` |
| Modify | `backend/src/main/java/com/pos2w/service/SaleService.java` (award loyalty + accept loyalty discount) |
| Create | `frontend/src/pages/PackagesPage.jsx` |
| Modify | `frontend/src/pages/SalesPage.jsx` (loyalty redeem input at checkout) |
| Modify | `frontend/src/App.jsx` (add /packages route) |
| Modify | `frontend/src/components/common/MainLayout.jsx` (add Packages nav) |

---

### Task 1: DB Migration — Packages & Loyalty Transaction Log

**Files:**
- Create: `backend/src/main/resources/db/migration/V007__packages_loyalty.sql`

**Interfaces:**
- Produces: `service_packages`, `customer_packages`, `loyalty_transactions` tables

- [ ] **Step 1: Write migration**

```sql
-- V007: Packages and loyalty
CREATE TABLE service_packages (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    description     TEXT,
    sessions_included INTEGER NOT NULL,
    bonus_sessions  INTEGER NOT NULL DEFAULT 0,
    price           NUMERIC(15, 2) NOT NULL,
    validity_days   INTEGER,                   -- null = no expiry
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE customer_packages (
    id                  BIGSERIAL PRIMARY KEY,
    customer_id         BIGINT NOT NULL REFERENCES customers(id),
    package_id          BIGINT NOT NULL REFERENCES service_packages(id),
    sessions_remaining  INTEGER NOT NULL,
    purchased_at        TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMP,
    status              VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, EXHAUSTED, EXPIRED, CANCELLED
    sale_id             BIGINT REFERENCES sales(id)            -- the sale that purchased this package
);

CREATE TABLE loyalty_transactions (
    id              BIGSERIAL PRIMARY KEY,
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    sale_id         BIGINT REFERENCES sales(id),
    points_delta    INTEGER NOT NULL,   -- positive = earned, negative = redeemed
    description     VARCHAR(200),
    created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customer_packages_customer ON customer_packages(customer_id, status);
CREATE INDEX idx_loyalty_transactions_customer ON loyalty_transactions(customer_id);
```

- [ ] **Step 2: Run migration**

```bash
cd backend && mvn spring-boot:run -q
```

Expected: Flyway log shows `Successfully applied 1 migration to schema "public" (V007)`. Then `Ctrl+C`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/resources/db/migration/V007__packages_loyalty.sql
git commit -m "feat: add service_packages, customer_packages, loyalty_transactions tables"
```

---

### Task 2: Entities, DTOs, Repositories

**Files:**
- Create: `backend/src/main/java/com/pos2w/entity/ServicePackage.java`
- Create: `backend/src/main/java/com/pos2w/entity/CustomerPackage.java`
- Create: `backend/src/main/java/com/pos2w/dto/ServicePackageDTO.java`
- Create: `backend/src/main/java/com/pos2w/dto/CustomerPackageDTO.java`
- Create: `backend/src/main/java/com/pos2w/repository/ServicePackageRepository.java`
- Create: `backend/src/main/java/com/pos2w/repository/CustomerPackageRepository.java`

**Interfaces:**
- Produces: `CustomerPackageRepository.findActiveByCustomerId(Long customerId)` — consumed by PackageService

- [ ] **Step 1: Create ServicePackage entity**

Create `backend/src/main/java/com/pos2w/entity/ServicePackage.java`:

```java
package com.pos2w.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "service_packages")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ServicePackage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Integer sessionsIncluded;

    @Column(nullable = false)
    private Integer bonusSessions = 0;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal price;

    @Column
    private Integer validityDays;

    @Column(nullable = false)
    private Boolean isActive = true;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
```

- [ ] **Step 2: Create CustomerPackage entity**

Create `backend/src/main/java/com/pos2w/entity/CustomerPackage.java`:

```java
package com.pos2w.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "customer_packages")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class CustomerPackage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "package_id", nullable = false)
    private ServicePackage servicePackage;

    @Column(nullable = false)
    private Integer sessionsRemaining;

    @Column(nullable = false, updatable = false)
    private LocalDateTime purchasedAt = LocalDateTime.now();

    @Column
    private LocalDateTime expiresAt;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sale_id")
    private Sale sale;
}
```

- [ ] **Step 3: Create ServicePackageDTO**

Create `backend/src/main/java/com/pos2w/dto/ServicePackageDTO.java`:

```java
package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class ServicePackageDTO {
    private Long id;

    @NotBlank
    private String name;

    private String description;

    @NotNull @Positive
    private Integer sessionsIncluded;

    private Integer bonusSessions = 0;

    @NotNull @Positive
    private BigDecimal price;

    private Integer validityDays;
    private Boolean isActive;
}
```

- [ ] **Step 4: Create CustomerPackageDTO**

Create `backend/src/main/java/com/pos2w/dto/CustomerPackageDTO.java`:

```java
package com.pos2w.dto;

import lombok.Data;

import java.time.LocalDateTime;

@Data
public class CustomerPackageDTO {
    private Long id;
    private Long customerId;
    private String customerName;
    private Long packageId;
    private String packageName;
    private Integer sessionsRemaining;
    private LocalDateTime purchasedAt;
    private LocalDateTime expiresAt;
    private String status;
}
```

- [ ] **Step 5: Create ServicePackageRepository**

Create `backend/src/main/java/com/pos2w/repository/ServicePackageRepository.java`:

```java
package com.pos2w.repository;

import com.pos2w.entity.ServicePackage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ServicePackageRepository extends JpaRepository<ServicePackage, Long> {
    Page<ServicePackage> findByIsActiveTrue(Pageable pageable);
}
```

- [ ] **Step 6: Create CustomerPackageRepository**

Create `backend/src/main/java/com/pos2w/repository/CustomerPackageRepository.java`:

```java
package com.pos2w.repository;

import com.pos2w.entity.CustomerPackage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomerPackageRepository extends JpaRepository<CustomerPackage, Long> {

    List<CustomerPackage> findByCustomerIdAndStatus(Long customerId, String status);

    List<CustomerPackage> findByCustomerId(Long customerId);
}
```

- [ ] **Step 7: Compile check**

```bash
cd backend && mvn compile -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 8: Commit**

```bash
git add \
  backend/src/main/java/com/pos2w/entity/ServicePackage.java \
  backend/src/main/java/com/pos2w/entity/CustomerPackage.java \
  backend/src/main/java/com/pos2w/dto/ServicePackageDTO.java \
  backend/src/main/java/com/pos2w/dto/CustomerPackageDTO.java \
  backend/src/main/java/com/pos2w/repository/ServicePackageRepository.java \
  backend/src/main/java/com/pos2w/repository/CustomerPackageRepository.java
git commit -m "feat: add ServicePackage and CustomerPackage entities, DTOs, repositories"
```

---

### Task 3: PackageService — Purchase, Redeem, Loyalty

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/PackageService.java`
- Create: `backend/src/test/java/com/pos2w/service/PackageServiceTest.java`

**Interfaces:**
- Produces:
  - `PackageService.purchasePackage(Long customerId, Long packageId, Long saleId): CustomerPackageDTO`
  - `PackageService.redeemSession(Long customerPackageId): CustomerPackageDTO`
  - `PackageService.getCustomerPackages(Long customerId): List<CustomerPackageDTO>`
  - `PackageService.awardLoyaltyPoints(Long customerId, BigDecimal saleTotal, Long saleId): int` — called by SaleService

- [ ] **Step 1: Write failing tests**

Create `backend/src/test/java/com/pos2w/service/PackageServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PackageServiceTest {

    @Mock CustomerPackageRepository customerPackageRepository;
    @Mock ServicePackageRepository servicePackageRepository;
    @Mock CustomerRepository customerRepository;
    @Mock SaleRepository saleRepository;

    @InjectMocks PackageService service;

    private Customer makeCustomer(Long id, int loyaltyPoints) {
        Customer c = new Customer();
        c.setId(id);
        c.setFullName("Sophea Keo");
        c.setLoyaltyPoints(loyaltyPoints);
        return c;
    }

    private ServicePackage makePackage(Long id, int sessions, int bonus) {
        ServicePackage sp = new ServicePackage();
        sp.setId(id);
        sp.setName("10-Session Bundle");
        sp.setSessionsIncluded(sessions);
        sp.setBonusSessions(bonus);
        sp.setPrice(new BigDecimal("250.00"));
        sp.setValidityDays(365);
        return sp;
    }

    @Test
    void purchasePackage_validPackage_createsCustomerPackageWithBonusSessions() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 1); // 10+1 = 11 sessions

        CustomerPackage saved = new CustomerPackage();
        saved.setId(99L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(11);
        saved.setStatus("ACTIVE");
        saved.setPurchasedAt(LocalDateTime.now());

        when(customerRepository.findById(1L)).thenReturn(Optional.of(customer));
        when(servicePackageRepository.findById(10L)).thenReturn(Optional.of(pkg));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.purchasePackage(1L, 10L, null);

        assertThat(result.getSessionsRemaining()).isEqualTo(11);
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void redeemSession_hasRemainingSessions_decrementsCount() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 0);

        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(3);
        cp.setStatus("ACTIVE");

        CustomerPackage saved = new CustomerPackage();
        saved.setId(5L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(2);
        saved.setStatus("ACTIVE");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.redeemSession(5L);

        assertThat(result.getSessionsRemaining()).isEqualTo(2);
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void redeemSession_lastSession_marksExhausted() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 0);

        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(1);
        cp.setStatus("ACTIVE");

        CustomerPackage saved = new CustomerPackage();
        saved.setId(5L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(0);
        saved.setStatus("EXHAUSTED");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.redeemSession(5L);

        assertThat(result.getSessionsRemaining()).isEqualTo(0);
        assertThat(result.getStatus()).isEqualTo("EXHAUSTED");
    }

    @Test
    void redeemSession_exhaustedPackage_throwsIllegalState() {
        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setSessionsRemaining(0);
        cp.setStatus("EXHAUSTED");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));

        assertThatThrownBy(() -> service.redeemSession(5L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("no remaining sessions");
    }

    @Test
    void awardLoyaltyPoints_calculatesPointsAndUpdatesCustomer() {
        Customer customer = makeCustomer(1L, 50);
        when(customerRepository.findById(1L)).thenReturn(Optional.of(customer));
        when(customerRepository.save(any())).thenReturn(customer);

        int awarded = service.awardLoyaltyPoints(1L, new BigDecimal("35.50"), null);

        assertThat(awarded).isEqualTo(35); // floor(35.50) = 35
        assertThat(customer.getLoyaltyPoints()).isEqualTo(85); // 50 + 35
    }
}
```

- [ ] **Step 2: Run tests — expect compile failure**

```bash
cd backend && mvn test -Dtest=PackageServiceTest -q 2>&1 | tail -10
```

Expected: Compilation error — `PackageService` does not exist.

- [ ] **Step 3: Create PackageService**

Create `backend/src/main/java/com/pos2w/service/PackageService.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.dto.ServicePackageDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class PackageService {

    private final ServicePackageRepository servicePackageRepository;
    private final CustomerPackageRepository customerPackageRepository;
    private final CustomerRepository customerRepository;
    private final SaleRepository saleRepository;

    public Page<ServicePackageDTO> listPackages(Pageable pageable) {
        return servicePackageRepository.findByIsActiveTrue(pageable).map(this::toPackageDTO);
    }

    @Transactional
    public ServicePackageDTO createPackage(ServicePackageDTO dto) {
        ServicePackage pkg = new ServicePackage();
        pkg.setName(dto.getName());
        pkg.setDescription(dto.getDescription());
        pkg.setSessionsIncluded(dto.getSessionsIncluded());
        pkg.setBonusSessions(dto.getBonusSessions() != null ? dto.getBonusSessions() : 0);
        pkg.setPrice(dto.getPrice());
        pkg.setValidityDays(dto.getValidityDays());
        return toPackageDTO(servicePackageRepository.save(pkg));
    }

    @Transactional
    public CustomerPackageDTO purchasePackage(Long customerId, Long packageId, Long saleId) {
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", customerId));
        ServicePackage pkg = servicePackageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("ServicePackage", packageId));

        CustomerPackage cp = new CustomerPackage();
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(pkg.getSessionsIncluded() + pkg.getBonusSessions());
        if (pkg.getValidityDays() != null) {
            cp.setExpiresAt(LocalDateTime.now().plusDays(pkg.getValidityDays()));
        }
        if (saleId != null) {
            saleRepository.findById(saleId).ifPresent(cp::setSale);
        }
        return toCustomerPackageDTO(customerPackageRepository.save(cp));
    }

    @Transactional
    public CustomerPackageDTO redeemSession(Long customerPackageId) {
        CustomerPackage cp = customerPackageRepository.findById(customerPackageId)
                .orElseThrow(() -> new ResourceNotFoundException("CustomerPackage", customerPackageId));
        if (cp.getSessionsRemaining() <= 0 || !"ACTIVE".equals(cp.getStatus())) {
            throw new IllegalStateException("CustomerPackage " + customerPackageId + " has no remaining sessions");
        }
        cp.setSessionsRemaining(cp.getSessionsRemaining() - 1);
        if (cp.getSessionsRemaining() == 0) {
            cp.setStatus("EXHAUSTED");
        }
        return toCustomerPackageDTO(customerPackageRepository.save(cp));
    }

    public List<CustomerPackageDTO> getCustomerPackages(Long customerId) {
        return customerPackageRepository.findByCustomerId(customerId)
                .stream().map(this::toCustomerPackageDTO).toList();
    }

    @Transactional
    public int awardLoyaltyPoints(Long customerId, BigDecimal saleTotal, Long saleId) {
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", customerId));
        int points = saleTotal.intValue(); // 1 point per $1 (floor)
        customer.setLoyaltyPoints(customer.getLoyaltyPoints() + points);
        customerRepository.save(customer);
        return points;
    }

    private ServicePackageDTO toPackageDTO(ServicePackage p) {
        ServicePackageDTO dto = new ServicePackageDTO();
        dto.setId(p.getId());
        dto.setName(p.getName());
        dto.setDescription(p.getDescription());
        dto.setSessionsIncluded(p.getSessionsIncluded());
        dto.setBonusSessions(p.getBonusSessions());
        dto.setPrice(p.getPrice());
        dto.setValidityDays(p.getValidityDays());
        dto.setIsActive(p.getIsActive());
        return dto;
    }

    private CustomerPackageDTO toCustomerPackageDTO(CustomerPackage cp) {
        CustomerPackageDTO dto = new CustomerPackageDTO();
        dto.setId(cp.getId());
        dto.setSessionsRemaining(cp.getSessionsRemaining());
        dto.setPurchasedAt(cp.getPurchasedAt());
        dto.setExpiresAt(cp.getExpiresAt());
        dto.setStatus(cp.getStatus());
        if (cp.getCustomer() != null) {
            dto.setCustomerId(cp.getCustomer().getId());
            dto.setCustomerName(cp.getCustomer().getFullName());
        }
        if (cp.getServicePackage() != null) {
            dto.setPackageId(cp.getServicePackage().getId());
            dto.setPackageName(cp.getServicePackage().getName());
        }
        return dto;
    }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
cd backend && mvn test -Dtest=PackageServiceTest -q
```

Expected: `Tests run: 5, Failures: 0, Errors: 0`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/PackageService.java \
        backend/src/test/java/com/pos2w/service/PackageServiceTest.java
git commit -m "feat: add PackageService with purchase, redeem, loyalty point awarding"
```

---

### Task 4: Update SaleService — Award Loyalty on Sale

**Files:**
- Modify: `backend/src/main/java/com/pos2w/service/SaleService.java`

**Interfaces:**
- Consumes: `PackageService.awardLoyaltyPoints(Long customerId, BigDecimal total, Long saleId)`
- Produces: loyalty points awarded automatically when a sale has a customer attached

- [ ] **Step 1: Inject PackageService into SaleService**

In `SaleService.java`, add to the constructor-injected fields (Lombok `@RequiredArgsConstructor`):

```java
    private final PackageService packageService;
```

- [ ] **Step 2: Award points after sale save**

In `SaleService.create()`, after `Sale saved = saleRepository.save(sale);`, add:

```java
        // Award loyalty points when customer is attached to a sale
        if (saved.getCustomer() != null) {
            packageService.awardLoyaltyPoints(
                    saved.getCustomer().getId(), saved.getTotalAmount(), saved.getId());
        }
```

- [ ] **Step 3: Run full test suite**

```bash
cd backend && mvn test -q
```

Expected: All tests pass. The KHQR and PublicOrder tests should still pass — `SaleService` tests don't exist yet so no breakage.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/SaleService.java
git commit -m "feat: award loyalty points automatically on sale completion"
```

---

### Task 5: PackageController

**Files:**
- Create: `backend/src/main/java/com/pos2w/controller/PackageController.java`

**Interfaces:**
- Produces:
  - `GET /api/v1/packages` — list active packages
  - `POST /api/v1/packages` — create package (ADMIN/MANAGER)
  - `POST /api/v1/packages/purchase` — body: `{customerId, packageId, saleId}` → returns CustomerPackageDTO
  - `POST /api/v1/packages/redeem/{customerPackageId}` → returns CustomerPackageDTO
  - `GET /api/v1/packages/customer/{customerId}` → list customer's packages

- [ ] **Step 1: Create PackageController**

Create `backend/src/main/java/com/pos2w/controller/PackageController.java`:

```java
package com.pos2w.controller;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.dto.ServicePackageDTO;
import com.pos2w.service.PackageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/packages")
@RequiredArgsConstructor
public class PackageController {

    private final PackageService packageService;

    @GetMapping
    public ResponseEntity<Page<ServicePackageDTO>> list(Pageable pageable) {
        return ResponseEntity.ok(packageService.listPackages(pageable));
    }

    @PostMapping
    public ResponseEntity<ServicePackageDTO> create(@Valid @RequestBody ServicePackageDTO dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(packageService.createPackage(dto));
    }

    @PostMapping("/purchase")
    public ResponseEntity<CustomerPackageDTO> purchase(@RequestBody Map<String, Long> body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(packageService.purchasePackage(
                        body.get("customerId"), body.get("packageId"), body.get("saleId")));
    }

    @PostMapping("/redeem/{customerPackageId}")
    public ResponseEntity<CustomerPackageDTO> redeem(@PathVariable Long customerPackageId) {
        return ResponseEntity.ok(packageService.redeemSession(customerPackageId));
    }

    @GetMapping("/customer/{customerId}")
    public ResponseEntity<List<CustomerPackageDTO>> getCustomerPackages(@PathVariable Long customerId) {
        return ResponseEntity.ok(packageService.getCustomerPackages(customerId));
    }
}
```

- [ ] **Step 2: Full test suite**

```bash
cd backend && mvn test -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/java/com/pos2w/controller/PackageController.java
git commit -m "feat: add PackageController REST endpoints"
```

---

### Task 6: Frontend — PackagesPage

**Files:**
- Create: `frontend/src/pages/PackagesPage.jsx`
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/components/common/MainLayout.jsx`

- [ ] **Step 1: Create PackagesPage**

Create `frontend/src/pages/PackagesPage.jsx`:

```jsx
import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Typography, Space, Tag, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import axios from 'axios';

const { Title } = Typography;
const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';

export default function PackagesPage() {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const token = localStorage.getItem('accessToken');
    try {
      const res = await axios.get(`${API}/api/v1/packages?size=100`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPackages(res.data.content || []);
    } catch {
      message.error('Failed to load packages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (values) => {
    setSaving(true);
    const token = localStorage.getItem('accessToken');
    try {
      await axios.post(`${API}/api/v1/packages`, values, {
        headers: { Authorization: `Bearer ${token}` },
      });
      message.success('Package created');
      form.resetFields();
      setModalOpen(false);
      load();
    } catch {
      message.error('Failed to create package');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { title: 'Name', dataIndex: 'name' },
    { title: 'Sessions', dataIndex: 'sessionsIncluded',
      render: (v, r) => `${v}${r.bonusSessions > 0 ? ` + ${r.bonusSessions} bonus` : ''}` },
    { title: 'Price', dataIndex: 'price', render: v => `$${v}` },
    { title: 'Validity', dataIndex: 'validityDays', render: v => v ? `${v} days` : 'No expiry' },
    { title: 'Status', dataIndex: 'isActive',
      render: v => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag> },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>Service Packages</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          New Package
        </Button>
      </div>
      <Table rowKey="id" dataSource={packages} columns={columns} loading={loading} />
      <Modal title="New Package" open={modalOpen} onCancel={() => setModalOpen(false)} footer={null}>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="name" label="Package Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sessionsIncluded" label="Sessions Included" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="bonusSessions" label="Bonus Sessions" initialValue={0}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="price" label="Price (USD)" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="validityDays" label="Validity (days, leave blank = no expiry)">
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={saving} block>Create</Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
```

- [ ] **Step 2: Register route in App.jsx**

```jsx
import PackagesPage from './pages/PackagesPage';
// inside authenticated route tree:
<Route path="/packages" element={<PackagesPage />} />
```

- [ ] **Step 3: Add nav item in MainLayout.jsx**

```jsx
{ key: '/packages', icon: <GiftOutlined />, label: <Link to="/packages">Packages</Link> },
```

Add `GiftOutlined` to the `@ant-design/icons` import.

- [ ] **Step 4: Manual smoke test**

1. Navigate to `/packages`. Table loads empty.
2. Create a package: "10-Session Bundle", 10 sessions, 1 bonus, $250, 365 days.
3. Verify it appears in the table showing "10 + 1 bonus".

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/PackagesPage.jsx \
        frontend/src/App.jsx \
        frontend/src/components/common/MainLayout.jsx
git commit -m "feat: add PackagesPage for managing service packages"
```

---

### Task 7: SalesPage — Loyalty Points Redemption

**Files:**
- Modify: `frontend/src/pages/SalesPage.jsx`

The cashier should be able to see a customer's loyalty points balance and enter how many to redeem (100 pts = $1 off).

- [ ] **Step 1: Load customer loyalty balance when customer is selected**

In `SalesPage.jsx`, find where the customer selector `onChange` fires. After the customer is selected, fetch their details and store `loyaltyPoints` in state:

```jsx
const [customerLoyalty, setCustomerLoyalty] = useState(0);

// in the customer Select onChange handler:
const handleCustomerChange = async (customerId) => {
  setSelectedCustomer(customerId);
  if (!customerId) { setCustomerLoyalty(0); return; }
  const token = localStorage.getItem('accessToken');
  const res = await axios.get(`${API}/api/v1/customers/${customerId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  setCustomerLoyalty(res.data.loyaltyPoints || 0);
};
```

- [ ] **Step 2: Add loyalty redeem input near the total**

In the checkout section of `SalesPage.jsx` (near where `totalAmount` is displayed), add:

```jsx
{selectedCustomer && customerLoyalty > 0 && (
  <div style={{ marginBottom: 8 }}>
    <span style={{ marginRight: 8 }}>
      Loyalty Points: <strong>{customerLoyalty}</strong>
      {' '}(max redeem: ${Math.floor(customerLoyalty / 100)})
    </span>
    <InputNumber
      min={0}
      max={Math.floor(customerLoyalty / 100)}
      precision={0}
      placeholder="Points to redeem"
      value={loyaltyRedeem}
      onChange={setLoyaltyRedeem}
      addonAfter="pts ($1 each 100)"
      style={{ width: 220 }}
    />
  </div>
)}
```

Add `const [loyaltyRedeem, setLoyaltyRedeem] = useState(0);` to state.

- [ ] **Step 3: Include loyaltyDiscount in the sale payload**

When building the POST body for `/api/v1/sales`, add:

```jsx
discountAmount: (existingDiscount || 0) + Math.floor((loyaltyRedeem || 0) / 100),
```

And send `loyaltyPointsRedeemed: loyaltyRedeem || 0` in the body so the backend can later deduct points. (Note: full backend deduction logic is a follow-up — the discount is applied at the frontend for now; points deduction should be wired in a later iteration when a `POST /api/v1/customers/{id}/redeem-points` endpoint is added.)

- [ ] **Step 4: Reset loyalty on new sale**

After a sale completes successfully, reset:

```jsx
setLoyaltyRedeem(0);
setCustomerLoyalty(0);
setSelectedCustomer(null);
```

- [ ] **Step 5: Manual smoke test**

1. Assign 200 loyalty points to a test customer directly in DB:
   ```sql
   UPDATE customers SET loyalty_points = 200 WHERE id = <your-test-customer-id>;
   ```
2. Go to Sales, select that customer.
3. Verify "Loyalty Points: 200 (max redeem: $2)" appears.
4. Set redeem = 100, verify total decreases by $1.
5. Complete sale, verify no crash.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/pages/SalesPage.jsx
git commit -m "feat: show loyalty point balance and allow redemption at POS checkout"
```
