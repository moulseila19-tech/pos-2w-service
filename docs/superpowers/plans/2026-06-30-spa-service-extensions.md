# Spa Service Extensions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the product schema to distinguish spa services (with duration) from physical products, and allow add-on services to be linked to primary services.

**Architecture:** Add three nullable columns to `products` (`service_type`, `duration_minutes`, `is_add_on`). No new tables needed. Backend entity, DTO, and service updated to pass these through. InventoryPage form gains new fields. Booking Plan (Plan 2) depends on `service_type` and `duration_minutes` being present.

**Tech Stack:** Flyway SQL migration, Spring Boot 3.2 / Java 17 / Lombok, React 18 + Ant Design 5, JUnit 5 + Mockito.

## Global Constraints

- Flyway naming: next migration is `V005__spa_service_fields.sql`
- Java package root: `com.pos2w`
- Lombok on all entities: `@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder`
- `service_type` values: `PRODUCT` (physical retail item) or `SERVICE` (spa treatment). Default `PRODUCT` keeps backward compatibility.
- `duration_minutes` is only meaningful when `service_type = 'SERVICE'`
- Do not break existing product CRUD — all new columns are nullable/defaulted

---

## File Map

| Action | File |
|--------|------|
| Create | `backend/src/main/resources/db/migration/V005__spa_service_fields.sql` |
| Modify | `backend/src/main/java/com/pos2w/entity/Product.java` |
| Modify | `backend/src/main/java/com/pos2w/dto/ProductDTO.java` |
| Modify | `backend/src/main/java/com/pos2w/service/ProductService.java` (mapToEntity + toDTO) |
| Create | `backend/src/test/java/com/pos2w/service/ProductServiceTest.java` |
| Modify | `frontend/src/pages/InventoryPage.jsx` (add service fields to form modal) |

---

### Task 1: DB Migration — Spa Service Columns

**Files:**
- Create: `backend/src/main/resources/db/migration/V005__spa_service_fields.sql`

**Interfaces:**
- Produces: `products.service_type VARCHAR(20) DEFAULT 'PRODUCT'`, `products.duration_minutes INTEGER`, `products.is_add_on BOOLEAN DEFAULT FALSE`

- [ ] **Step 1: Write the migration**

```sql
-- V005: Spa service fields on products
ALTER TABLE products
    ADD COLUMN service_type     VARCHAR(20)  NOT NULL DEFAULT 'PRODUCT', -- PRODUCT | SERVICE
    ADD COLUMN duration_minutes INTEGER,                                   -- null for physical products
    ADD COLUMN is_add_on        BOOLEAN      NOT NULL DEFAULT FALSE;

CREATE INDEX idx_products_service_type ON products(service_type);
```

Save to `backend/src/main/resources/db/migration/V005__spa_service_fields.sql`.

- [ ] **Step 2: Verify migration runs**

```bash
cd backend && mvn spring-boot:run -q
```

Expected: Spring starts, Flyway log shows `Successfully applied 1 migration to schema "public" (V005)`.  
Then `Ctrl+C` to stop.

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/resources/db/migration/V005__spa_service_fields.sql
git commit -m "feat: add service_type, duration_minutes, is_add_on to products"
```

---

### Task 2: Backend — Entity, DTO, Service

**Files:**
- Modify: `backend/src/main/java/com/pos2w/entity/Product.java`
- Modify: `backend/src/main/java/com/pos2w/dto/ProductDTO.java`
- Modify: `backend/src/main/java/com/pos2w/service/ProductService.java`
- Create: `backend/src/test/java/com/pos2w/service/ProductServiceTest.java`

**Interfaces:**
- Consumes: V005 columns on `products`
- Produces: `ProductDTO.serviceType`, `ProductDTO.durationMinutes`, `ProductDTO.isAddOn` — used by Plan 2 (Booking System)

- [ ] **Step 1: Write failing test**

Create `backend/src/test/java/com/pos2w/service/ProductServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.ProductDTO;
import com.pos2w.entity.Category;
import com.pos2w.entity.Product;
import com.pos2w.repository.CategoryRepository;
import com.pos2w.repository.InventoryRepository;
import com.pos2w.repository.ProductRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock ProductRepository productRepository;
    @Mock CategoryRepository categoryRepository;
    @Mock FileStorageService fileStorageService;
    @Mock InventoryRepository inventoryRepository;

    @InjectMocks ProductService service;

    @Test
    void create_serviceProduct_persistsServiceTypeAndDuration() {
        ProductDTO dto = new ProductDTO();
        dto.setSku("SVC-001");
        dto.setName("Swedish Massage");
        dto.setUnitPrice(new BigDecimal("30.00"));
        dto.setCostPrice(BigDecimal.ZERO);
        dto.setServiceType("SERVICE");
        dto.setDurationMinutes(60);
        dto.setIsAddOn(false);

        Product saved = new Product();
        saved.setId(1L);
        saved.setSku("SVC-001");
        saved.setName("Swedish Massage");
        saved.setUnitPrice(new BigDecimal("30.00"));
        saved.setCostPrice(BigDecimal.ZERO);
        saved.setServiceType("SERVICE");
        saved.setDurationMinutes(60);
        saved.setIsAddOn(false);

        when(productRepository.save(any())).thenReturn(saved);
        when(inventoryRepository.sumStockByProductId(any())).thenReturn(0L);

        ProductDTO result = service.create(dto);

        assertThat(result.getServiceType()).isEqualTo("SERVICE");
        assertThat(result.getDurationMinutes()).isEqualTo(60);
        assertThat(result.getIsAddOn()).isFalse();
    }

    @Test
    void create_physicalProduct_defaultsToProductType() {
        ProductDTO dto = new ProductDTO();
        dto.setSku("PROD-001");
        dto.setName("Massage Oil");
        dto.setUnitPrice(new BigDecimal("5.00"));
        dto.setCostPrice(new BigDecimal("2.00"));

        Product saved = new Product();
        saved.setId(2L);
        saved.setSku("PROD-001");
        saved.setName("Massage Oil");
        saved.setUnitPrice(new BigDecimal("5.00"));
        saved.setCostPrice(new BigDecimal("2.00"));
        saved.setServiceType("PRODUCT");
        saved.setIsAddOn(false);

        when(productRepository.save(any())).thenReturn(saved);
        when(inventoryRepository.sumStockByProductId(any())).thenReturn(10L);

        ProductDTO result = service.create(dto);

        assertThat(result.getServiceType()).isEqualTo("PRODUCT");
        assertThat(result.getDurationMinutes()).isNull();
    }
}
```

- [ ] **Step 2: Run test — expect compile failure**

```bash
cd backend && mvn test -pl . -Dtest=ProductServiceTest -q 2>&1 | tail -20
```

Expected: Compilation error — `serviceType`, `durationMinutes`, `isAddOn` do not exist on `ProductDTO` or `Product`.

- [ ] **Step 3: Add fields to Product entity**

In `backend/src/main/java/com/pos2w/entity/Product.java`, add after the `imageUrl` field:

```java
    @Column(nullable = false, length = 20)
    private String serviceType = "PRODUCT"; // PRODUCT | SERVICE

    @Column
    private Integer durationMinutes;

    @Column(nullable = false)
    private Boolean isAddOn = false;
```

- [ ] **Step 4: Add fields to ProductDTO**

In `backend/src/main/java/com/pos2w/dto/ProductDTO.java`, add after `isActive`:

```java
    private String serviceType;   // PRODUCT | SERVICE
    private Integer durationMinutes;
    private Boolean isAddOn;
```

- [ ] **Step 5: Update ProductService.mapToEntity**

In `backend/src/main/java/com/pos2w/service/ProductService.java`, inside `mapToEntity()` add after the `isActive` block:

```java
        if (dto.getServiceType() != null) {
            product.setServiceType(dto.getServiceType());
        }
        product.setDurationMinutes(dto.getDurationMinutes());
        if (dto.getIsAddOn() != null) {
            product.setIsAddOn(dto.getIsAddOn());
        }
```

- [ ] **Step 6: Update ProductService.toDTO**

In `toDTO()`, add after the `isActive` line:

```java
        dto.setServiceType(p.getServiceType());
        dto.setDurationMinutes(p.getDurationMinutes());
        dto.setIsAddOn(p.getIsAddOn());
```

- [ ] **Step 7: Run tests — expect pass**

```bash
cd backend && mvn test -Dtest=ProductServiceTest -q
```

Expected: `Tests run: 2, Failures: 0, Errors: 0`.

- [ ] **Step 8: Run full backend test suite**

```bash
cd backend && mvn test -q
```

Expected: All tests pass.

- [ ] **Step 9: Commit**

```bash
git add backend/src/main/java/com/pos2w/entity/Product.java \
        backend/src/main/java/com/pos2w/dto/ProductDTO.java \
        backend/src/main/java/com/pos2w/service/ProductService.java \
        backend/src/test/java/com/pos2w/service/ProductServiceTest.java
git commit -m "feat: expose serviceType, durationMinutes, isAddOn on product API"
```

---

### Task 3: Frontend — InventoryPage Service Fields

**Files:**
- Modify: `frontend/src/pages/InventoryPage.jsx`

**Interfaces:**
- Consumes: `ProductDTO.serviceType`, `ProductDTO.durationMinutes`, `ProductDTO.isAddOn` from backend

- [ ] **Step 1: Open InventoryPage and locate the product form modal**

Read `frontend/src/pages/InventoryPage.jsx`. Find the `<Form>` inside the product modal (the section with fields for `sku`, `name`, `unitPrice`).

- [ ] **Step 2: Add imports at the top of InventoryPage.jsx**

Add `InputNumber, Select, Switch` to the existing `antd` import if not already present. The import line should look like:

```jsx
import { Button, Form, Input, InputNumber, Modal, Select, Switch, Table, Upload, message } from 'antd';
```

- [ ] **Step 3: Add Service Type field to form**

Inside the product form, after the `description` Form.Item, add:

```jsx
<Form.Item name="serviceType" label="Type" initialValue="PRODUCT">
  <Select>
    <Select.Option value="PRODUCT">Physical Product</Select.Option>
    <Select.Option value="SERVICE">Spa Service</Select.Option>
  </Select>
</Form.Item>

<Form.Item
  noStyle
  shouldUpdate={(prev, cur) => prev.serviceType !== cur.serviceType}
>
  {({ getFieldValue }) =>
    getFieldValue('serviceType') === 'SERVICE' ? (
      <Form.Item name="durationMinutes" label="Duration (minutes)">
        <InputNumber min={5} max={480} step={5} style={{ width: '100%' }} />
      </Form.Item>
    ) : null
  }
</Form.Item>

<Form.Item name="isAddOn" label="Add-on Service" valuePropName="checked" initialValue={false}>
  <Switch />
</Form.Item>
```

- [ ] **Step 4: Make sure the table shows service type**

In the `columns` array of the product Table, add a column after `name`:

```jsx
{
  title: 'Type',
  dataIndex: 'serviceType',
  width: 100,
  render: (t) => t === 'SERVICE' ? <Tag color="blue">Service</Tag> : <Tag>Product</Tag>,
},
```

Add `Tag` to the antd import.

- [ ] **Step 5: Verify form values are sent in create/update payload**

The `onFinish` handler should already spread `values` to the API call. Confirm the PATCH/POST body includes `serviceType`, `durationMinutes`, `isAddOn`. No change needed if `values` is sent as-is.

- [ ] **Step 6: Manual smoke test**

Start backend and frontend:
```bash
# terminal 1
cd backend && mvn spring-boot:run

# terminal 2
cd frontend && npm run dev
```

1. Log in as admin. Go to Inventory.
2. Create a new product, set Type = "Spa Service", Duration = 60.
3. Verify it saves and the table shows "Service" tag.
4. Edit it, confirm duration field is pre-filled.
5. Set Type = Physical Product, verify duration field disappears.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/pages/InventoryPage.jsx
git commit -m "feat: add service type and duration fields to inventory product form"
```
