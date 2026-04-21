# Customer-Facing Online Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a public-facing store at `/store` where customers browse products and place guest orders (name + phone), paying via KHQR or in-store, without creating an account.

**Architecture:** Three public React routes (`/store`, `/store/checkout`, `/store/confirmation`) share a `CartContext` (useReducer + localStorage). A new Spring endpoint `POST /api/v1/orders/public` accepts unauthenticated guest orders and deducts inventory from the Main Store (location_id=1). `GET /api/v1/products` is made public. The existing `KhqrModal` is reused for KHQR payment.

**Tech Stack:** React 18 + Vite + Ant Design 5, Spring Boot 3.2 / Java 17, PostgreSQL (Flyway V004 migration), Axios.

---

### Task 1: DB Migration — Add Guest Order Fields

**Files:**
- Create: `backend/src/main/resources/db/migration/V004__public_order_fields.sql`
- Modify: `backend/src/main/java/com/pos2w/entity/Order.java`

- [ ] **Step 1: Create the migration file**

Create `backend/src/main/resources/db/migration/V004__public_order_fields.sql`:

```sql
-- V004: Add guest order fields for public online store
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS customer_name    VARCHAR(150),
    ADD COLUMN IF NOT EXISTS customer_phone   VARCHAR(30),
    ADD COLUMN IF NOT EXISTS delivery_address TEXT,
    ADD COLUMN IF NOT EXISTS fulfillment_type VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
    ADD COLUMN IF NOT EXISTS source           VARCHAR(20) NOT NULL DEFAULT 'POS',
    ADD COLUMN IF NOT EXISTS payment_method   VARCHAR(30);
```

- [ ] **Step 2: Update the Order entity**

Open `backend/src/main/java/com/pos2w/entity/Order.java`. After the `syncStatus` field, add:

```java
@Column(length = 150)
private String customerName;

@Column(length = 30)
private String customerPhone;

@Column(columnDefinition = "TEXT")
private String deliveryAddress;

@Column(nullable = false, length = 20)
private String fulfillmentType = "PICKUP"; // PICKUP, DELIVERY

@Column(nullable = false, length = 20)
private String source = "POS"; // POS, ONLINE

@Column(length = 30)
private String paymentMethod;
```

- [ ] **Step 3: Run backend to verify migration applies cleanly**

```bash
cd backend
/c/Users/Dell/.m2/wrapper/dists/apache-maven-3.6.3-bin/1iopthnavndlasol9gbrbg6bf2/apache-maven-3.6.3/bin/mvn -s mvn-settings.xml spring-boot:run
```

Expected: `Successfully applied 1 migration to schema "public"` in the logs, then `Started Pos2wApplication`.

- [ ] **Step 4: Stop the backend (Ctrl+C)**

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/resources/db/migration/V004__public_order_fields.sql \
        backend/src/main/java/com/pos2w/entity/Order.java
git commit -m "feat: add guest order fields to orders table (V004 migration)"
```

---

### Task 2: Backend — Stock Quantity on ProductDTO + Public Security Rules

**Files:**
- Modify: `backend/src/main/java/com/pos2w/dto/ProductDTO.java`
- Modify: `backend/src/main/java/com/pos2w/repository/InventoryRepository.java`
- Modify: `backend/src/main/java/com/pos2w/service/ProductService.java`
- Modify: `backend/src/main/java/com/pos2w/config/SecurityConfig.java`

- [ ] **Step 1: Add `stockQuantity` field to ProductDTO**

In `backend/src/main/java/com/pos2w/dto/ProductDTO.java`, add after the `isActive` field:

```java
private Integer stockQuantity; // total across all inventory locations, computed on read
```

- [ ] **Step 2: Add sum query to InventoryRepository**

In `backend/src/main/java/com/pos2w/repository/InventoryRepository.java`, add:

```java
@org.springframework.data.jpa.repository.Query(
    "SELECT COALESCE(SUM(i.quantityOnHand), 0) FROM Inventory i WHERE i.product.id = :productId")
Integer sumStockByProductId(
    @org.springframework.data.repository.query.Param("productId") Long productId);
```

- [ ] **Step 3: Inject InventoryRepository into ProductService and populate stockQuantity**

In `backend/src/main/java/com/pos2w/service/ProductService.java`:

Add `InventoryRepository` to the existing `@RequiredArgsConstructor` fields (add a new `private final` field):

```java
private final InventoryRepository inventoryRepository;
```

Then in the existing `toDTO(Product p)` private method, add this line **before** the `return dto;` statement:

```java
dto.setStockQuantity(inventoryRepository.sumStockByProductId(p.getId()));
```

- [ ] **Step 4: Open GET /api/v1/products and POST /api/v1/orders/public in SecurityConfig**

In `backend/src/main/java/com/pos2w/config/SecurityConfig.java`, inside the `authorizeHttpRequests` lambda, add these two lines **before** `.anyRequest().authenticated()`:

```java
.requestMatchers(org.springframework.http.HttpMethod.GET,
    "/api/v1/products", "/api/v1/products/**").permitAll()
.requestMatchers(org.springframework.http.HttpMethod.POST,
    "/api/v1/orders/public").permitAll()
```

- [ ] **Step 5: Start backend and verify stockQuantity is returned**

```bash
cd backend
/c/Users/Dell/.m2/wrapper/dists/apache-maven-3.6.3-bin/1iopthnavndlasol9gbrbg6bf2/apache-maven-3.6.3/bin/mvn -s mvn-settings.xml spring-boot:run
```

In a second terminal (no auth header needed now):

```bash
curl -s http://localhost:8080/api/v1/products | python -m json.tool | head -40
```

Expected: JSON response with a `content` array where each product has `"stockQuantity": 0` (or a positive number if inventory rows exist).

- [ ] **Step 6: Stop the backend (Ctrl+C)**

- [ ] **Step 7: Commit**

```bash
git add backend/src/main/java/com/pos2w/dto/ProductDTO.java \
        backend/src/main/java/com/pos2w/repository/InventoryRepository.java \
        backend/src/main/java/com/pos2w/service/ProductService.java \
        backend/src/main/java/com/pos2w/config/SecurityConfig.java
git commit -m "feat: expose stockQuantity on ProductDTO and open products + public-order endpoints"
```

---

### Task 3: Backend — PublicOrder DTOs

**Files:**
- Create: `backend/src/main/java/com/pos2w/dto/PublicOrderItemRequest.java`
- Create: `backend/src/main/java/com/pos2w/dto/PublicOrderRequest.java`
- Create: `backend/src/main/java/com/pos2w/dto/PublicOrderResponse.java`

- [ ] **Step 1: Create PublicOrderItemRequest**

```java
package com.pos2w.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class PublicOrderItemRequest {
    @NotNull
    private Long productId;

    @NotNull
    @Min(1)
    private Integer quantity;
}
```

- [ ] **Step 2: Create PublicOrderRequest**

```java
package com.pos2w.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

import java.util.List;

@Data
public class PublicOrderRequest {
    @NotBlank
    private String customerName;

    @NotBlank
    @Pattern(regexp = "^[0-9+\\- ]{6,20}$", message = "Invalid phone number")
    private String customerPhone;

    @NotBlank
    private String fulfillmentType; // PICKUP or DELIVERY

    private String deliveryAddress; // required when fulfillmentType = DELIVERY

    @NotBlank
    private String paymentMethod; // KHQR or PAY_IN_STORE

    @NotEmpty
    private List<PublicOrderItemRequest> items;
}
```

- [ ] **Step 3: Create PublicOrderResponse**

```java
package com.pos2w.dto;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class PublicOrderResponse {
    private Long orderId;
    private String orderNumber;
}
```

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/dto/PublicOrderItemRequest.java \
        backend/src/main/java/com/pos2w/dto/PublicOrderRequest.java \
        backend/src/main/java/com/pos2w/dto/PublicOrderResponse.java
git commit -m "feat: add PublicOrderItemRequest, PublicOrderRequest, PublicOrderResponse DTOs"
```

---

### Task 4: Backend — PublicOrderService + Controller + Tests

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/PublicOrderService.java`
- Create: `backend/src/main/java/com/pos2w/controller/PublicOrderController.java`
- Create: `backend/src/test/java/com/pos2w/service/PublicOrderServiceTest.java`

- [ ] **Step 1: Write the failing test**

Create `backend/src/test/java/com/pos2w/service/PublicOrderServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.PublicOrderItemRequest;
import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.entity.*;
import com.pos2w.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PublicOrderServiceTest {

    @Mock OrderRepository orderRepository;
    @Mock ProductRepository productRepository;
    @Mock InventoryRepository inventoryRepository;
    @Mock LocationRepository locationRepository;

    @InjectMocks PublicOrderService publicOrderService;

    private Product product;
    private Inventory inventory;
    private Location location;

    @BeforeEach
    void setUp() {
        location = new Location();
        location.setId(1L);
        location.setName("Main Store");

        product = new Product();
        product.setId(10L);
        product.setName("USB-C Hub");
        product.setUnitPrice(new BigDecimal("12.90"));
        product.setIsActive(true);

        inventory = new Inventory();
        inventory.setId(1L);
        inventory.setProduct(product);
        inventory.setLocation(location);
        inventory.setQuantityOnHand(5);
    }

    @Test
    void createOrder_happyPath_returnsOrderIdAndNumber() {
        when(locationRepository.findById(1L)).thenReturn(Optional.of(location));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductIdAndLocationId(10L, 1L))
                .thenReturn(Optional.of(inventory));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(99L);
            o.setOrderNumber("ONL-ABCD1234");
            return o;
        });

        PublicOrderResponse resp = publicOrderService.createOrder(buildRequest("PICKUP", "KHQR"));

        assertThat(resp.getOrderId()).isEqualTo(99L);
        assertThat(resp.getOrderNumber()).isEqualTo("ONL-ABCD1234");
        assertThat(inventory.getQuantityOnHand()).isEqualTo(4);
        verify(inventoryRepository).save(inventory);
    }

    @Test
    void createOrder_outOfStock_throwsIllegalArgument() {
        inventory.setQuantityOnHand(0);

        when(locationRepository.findById(1L)).thenReturn(Optional.of(location));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductIdAndLocationId(10L, 1L))
                .thenReturn(Optional.of(inventory));

        assertThatThrownBy(() -> publicOrderService.createOrder(buildRequest("PICKUP", "KHQR")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("out of stock");
    }

    @Test
    void createOrder_deliveryWithoutAddress_throwsIllegalArgument() {
        PublicOrderRequest req = buildRequest("DELIVERY", "PAY_IN_STORE");
        req.setDeliveryAddress(null);

        assertThatThrownBy(() -> publicOrderService.createOrder(req))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Delivery address is required");
    }

    private PublicOrderRequest buildRequest(String fulfillmentType, String paymentMethod) {
        PublicOrderItemRequest item = new PublicOrderItemRequest();
        item.setProductId(10L);
        item.setQuantity(1);

        PublicOrderRequest req = new PublicOrderRequest();
        req.setCustomerName("Seila");
        req.setCustomerPhone("012345678");
        req.setFulfillmentType(fulfillmentType);
        req.setDeliveryAddress("123 Street");
        req.setPaymentMethod(paymentMethod);
        req.setItems(List.of(item));
        return req;
    }
}
```

- [ ] **Step 2: Run test — expect compile failure (class doesn't exist yet)**

```bash
cd backend
/c/Users/Dell/.m2/wrapper/dists/apache-maven-3.6.3-bin/1iopthnavndlasol9gbrbg6bf2/apache-maven-3.6.3/bin/mvn -s mvn-settings.xml test -Dtest=PublicOrderServiceTest -q 2>&1 | tail -10
```

Expected: `COMPILATION ERROR` — `PublicOrderService` cannot be found.

- [ ] **Step 3: Create PublicOrderService**

Create `backend/src/main/java/com/pos2w/service/PublicOrderService.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.PublicOrderItemRequest;
import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.entity.*;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PublicOrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final InventoryRepository inventoryRepository;
    private final LocationRepository locationRepository;

    private static final Long DEFAULT_LOCATION_ID = 1L;

    @Transactional
    public PublicOrderResponse createOrder(PublicOrderRequest req) {
        if ("DELIVERY".equals(req.getFulfillmentType()) &&
                (req.getDeliveryAddress() == null || req.getDeliveryAddress().isBlank())) {
            throw new IllegalArgumentException("Delivery address is required for delivery orders");
        }

        Location location = locationRepository.findById(DEFAULT_LOCATION_ID)
                .orElseThrow(() -> new IllegalStateException("Default location not configured"));

        Order order = new Order();
        order.setCustomerName(req.getCustomerName());
        order.setCustomerPhone(req.getCustomerPhone());
        order.setFulfillmentType(req.getFulfillmentType());
        order.setDeliveryAddress(req.getDeliveryAddress());
        order.setPaymentMethod(req.getPaymentMethod());
        order.setSource("ONLINE");
        order.setStatus("PENDING");
        order.setLocation(location);
        order.setOrderNumber(generateOrderNumber());

        BigDecimal subtotal = BigDecimal.ZERO;

        for (PublicOrderItemRequest itemReq : req.getItems()) {
            Product product = productRepository.findById(itemReq.getProductId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Product not found: " + itemReq.getProductId()));

            Inventory inv = inventoryRepository
                    .findByProductIdAndLocationId(product.getId(), DEFAULT_LOCATION_ID)
                    .orElseThrow(() -> new IllegalArgumentException(
                            product.getName() + " is out of stock"));

            if (inv.getQuantityOnHand() < itemReq.getQuantity()) {
                throw new IllegalArgumentException(
                        product.getName() + " is out of stock (available: "
                                + inv.getQuantityOnHand() + ")");
            }

            inv.setQuantityOnHand(inv.getQuantityOnHand() - itemReq.getQuantity());
            inventoryRepository.save(inv);

            BigDecimal lineTotal = product.getUnitPrice()
                    .multiply(BigDecimal.valueOf(itemReq.getQuantity()));
            subtotal = subtotal.add(lineTotal);

            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setProduct(product);
            item.setQuantity(itemReq.getQuantity());
            item.setUnitPrice(product.getUnitPrice());
            item.setLineTotal(lineTotal);
            order.getItems().add(item);
        }

        order.setSubtotal(subtotal);
        order.setTotalAmount(subtotal);

        Order saved = orderRepository.save(order);
        return new PublicOrderResponse(saved.getId(), saved.getOrderNumber());
    }

    private String generateOrderNumber() {
        return "ONL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }
}
```

- [ ] **Step 4: Create PublicOrderController**

Create `backend/src/main/java/com/pos2w/controller/PublicOrderController.java`:

```java
package com.pos2w.controller;

import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.service.PublicOrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class PublicOrderController {

    private final PublicOrderService publicOrderService;

    @PostMapping("/public")
    public ResponseEntity<PublicOrderResponse> createPublicOrder(
            @Valid @RequestBody PublicOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(publicOrderService.createOrder(request));
    }
}
```

- [ ] **Step 5: Run tests — expect 3 PASS**

```bash
cd backend
/c/Users/Dell/.m2/wrapper/dists/apache-maven-3.6.3-bin/1iopthnavndlasol9gbrbg6bf2/apache-maven-3.6.3/bin/mvn -s mvn-settings.xml test -Dtest=PublicOrderServiceTest -q 2>&1 | tail -10
```

Expected: `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`

- [ ] **Step 6: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/PublicOrderService.java \
        backend/src/main/java/com/pos2w/controller/PublicOrderController.java \
        backend/src/test/java/com/pos2w/service/PublicOrderServiceTest.java
git commit -m "feat: add PublicOrderService + controller for guest orders (with 3 tests)"
```

---

### Task 5: Frontend — CartContext

**Files:**
- Create: `frontend/src/context/CartContext.jsx`

- [ ] **Step 1: Create CartContext.jsx**

Create `frontend/src/context/CartContext.jsx`:

```jsx
import React, { createContext, useContext, useReducer, useEffect } from 'react'

const STORAGE_KEY = 'pos2w_cart'

const CartContext = createContext(null)

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD_ITEM': {
      const existing = state.find(i => i.productId === action.item.productId)
      if (existing) {
        return state.map(i =>
          i.productId === action.item.productId
            ? { ...i, quantity: i.quantity + 1 }
            : i
        )
      }
      return [...state, { ...action.item, quantity: 1 }]
    }
    case 'REMOVE_ITEM':
      return state.filter(i => i.productId !== action.productId)
    case 'UPDATE_QTY':
      return state
        .map(i => i.productId === action.productId ? { ...i, quantity: action.quantity } : i)
        .filter(i => i.quantity > 0)
    case 'CLEAR_CART':
      return []
    default:
      return state
  }
}

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(cartReducer, [], loadCart)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const addItem = (item) => dispatch({ type: 'ADD_ITEM', item })
  const removeItem = (productId) => dispatch({ type: 'REMOVE_ITEM', productId })
  const updateQty = (productId, quantity) => dispatch({ type: 'UPDATE_QTY', productId, quantity })
  const clearCart = () => dispatch({ type: 'CLEAR_CART' })

  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0)

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, updateQty, clearCart, total, itemCount }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/context/CartContext.jsx
git commit -m "feat: add CartContext with useReducer and localStorage persistence"
```

---

### Task 6: Frontend — StoreLayout + CategoryTabs

**Files:**
- Create: `frontend/src/layouts/StoreLayout.jsx`
- Create: `frontend/src/components/store/CategoryTabs.jsx`

(You will need to create the `frontend/src/layouts/` and `frontend/src/components/store/` directories — they do not exist yet.)

- [ ] **Step 1: Create CategoryTabs.jsx**

Create `frontend/src/components/store/CategoryTabs.jsx`:

```jsx
import React from 'react'

export default function CategoryTabs({ categories, selected, onSelect }) {
  const all = [{ id: null, name: 'All' }, ...categories]
  return (
    <div style={{
      background: '#fff',
      borderBottom: '1px solid #f0f0f0',
      padding: '8px 16px',
      display: 'flex',
      gap: 6,
      overflowX: 'auto',
    }}>
      {all.map(cat => (
        <button
          key={cat.id ?? 'all'}
          onClick={() => onSelect(cat.id)}
          style={{
            background: selected === cat.id ? '#1677ff' : '#f5f5f5',
            color: selected === cat.id ? '#fff' : '#595959',
            border: 'none',
            borderRadius: 16,
            padding: '4px 14px',
            fontSize: 13,
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            fontWeight: selected === cat.id ? 500 : 400,
          }}
        >
          {cat.name}
        </button>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: Create StoreLayout.jsx**

Create `frontend/src/layouts/StoreLayout.jsx`:

```jsx
import React, { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { Badge, Button, Input } from 'antd'
import { ShoppingCartOutlined } from '@ant-design/icons'
import { CartProvider, useCart } from '../context/CartContext.jsx'

function StoreNavbar({ searchValue, onSearch }) {
  const { itemCount } = useCart()
  const navigate = useNavigate()
  return (
    <div style={{
      background: '#1677ff',
      padding: '10px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <div
        style={{ color: '#fff', fontWeight: 'bold', fontSize: 16, cursor: 'pointer' }}
        onClick={() => navigate('/store')}
      >
        POS 2 Ways Store
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Input.Search
          value={searchValue}
          onChange={e => onSearch(e.target.value)}
          onSearch={onSearch}
          placeholder="Search products..."
          style={{ width: 200 }}
          size="small"
        />
        <Badge count={itemCount} showZero={false}>
          <Button
            shape="circle"
            icon={<ShoppingCartOutlined />}
            style={{ background: '#fff', color: '#1677ff' }}
            onClick={() => navigate('/store/checkout')}
          />
        </Badge>
      </div>
    </div>
  )
}

function StoreLayoutInner() {
  const [search, setSearch] = useState('')
  return (
    <div style={{ minHeight: '100vh', background: '#f8f9fa' }}>
      <StoreNavbar searchValue={search} onSearch={setSearch} />
      <Outlet context={{ search }} />
    </div>
  )
}

export default function StoreLayout() {
  return (
    <CartProvider>
      <StoreLayoutInner />
    </CartProvider>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/layouts/StoreLayout.jsx \
        frontend/src/components/store/CategoryTabs.jsx
git commit -m "feat: add StoreLayout with sticky navbar and CategoryTabs"
```

---

### Task 7: Frontend — ProductCard + CartDrawer

**Files:**
- Create: `frontend/src/components/store/ProductCard.jsx`
- Create: `frontend/src/components/store/CartDrawer.jsx`

- [ ] **Step 1: Create ProductCard.jsx**

Create `frontend/src/components/store/ProductCard.jsx`:

```jsx
import React from 'react'
import { Button, Tag } from 'antd'
import { useCart } from '../../context/CartContext.jsx'

export default function ProductCard({ product }) {
  const { items, addItem } = useCart()
  const inCart = items.find(i => i.productId === product.id)
  const outOfStock = (product.stockQuantity ?? 0) <= 0

  function handleAdd() {
    if (outOfStock) return
    addItem({
      productId: product.id,
      name: product.name,
      unitPrice: Number(product.unitPrice),
      categoryName: product.categoryName,
    })
  }

  return (
    <div style={{
      background: '#fff',
      borderRadius: 8,
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        background: '#e8f4fd',
        height: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 36,
        position: 'relative',
      }}>
        {product.imageUrl
          ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )
          : '🛒'}
        {outOfStock && (
          <Tag color="red" style={{ position: 'absolute', top: 6, right: 6 }}>Out of Stock</Tag>
        )}
      </div>
      <div style={{ padding: '10px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{product.name}</div>
        <div style={{ fontSize: 11, color: '#8c8c8c' }}>{product.categoryName || '—'}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
          <span style={{ fontSize: 14, fontWeight: 'bold', color: '#1677ff' }}>
            ${Number(product.unitPrice).toFixed(2)}
          </span>
          <Button
            size="small"
            type={inCart ? 'default' : 'primary'}
            disabled={outOfStock}
            onClick={handleAdd}
          >
            {inCart ? `In Cart (${inCart.quantity})` : '+ Add'}
          </Button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create CartDrawer.jsx**

Create `frontend/src/components/store/CartDrawer.jsx`:

```jsx
import React from 'react'
import { Button, InputNumber, Empty, Divider } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../../context/CartContext.jsx'

export default function CartDrawer() {
  const { items, removeItem, updateQty, total, itemCount } = useCart()
  const navigate = useNavigate()

  return (
    <div style={{
      width: 240,
      minWidth: 240,
      background: '#fff',
      borderLeft: '1px solid #f0f0f0',
      display: 'flex',
      flexDirection: 'column',
      height: 'calc(100vh - 54px)',
      position: 'sticky',
      top: 54,
    }}>
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid #f0f0f0',
        fontWeight: 'bold',
        color: '#1677ff',
      }}>
        Cart ({itemCount} {itemCount === 1 ? 'item' : 'items'})
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px' }}>
        {items.length === 0
          ? <Empty description="Your cart is empty" style={{ marginTop: 40 }} />
          : items.map(item => (
            <div key={item.productId} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{item.name}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <InputNumber
                  min={1}
                  max={99}
                  value={item.quantity}
                  size="small"
                  style={{ width: 70 }}
                  onChange={val => val > 0
                    ? updateQty(item.productId, val)
                    : removeItem(item.productId)}
                />
                <span style={{ fontWeight: 'bold', color: '#1677ff' }}>
                  ${(item.unitPrice * item.quantity).toFixed(2)}
                </span>
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => removeItem(item.productId)}
                />
              </div>
              <Divider style={{ margin: '8px 0' }} />
            </div>
          ))
        }
      </div>

      <div style={{ padding: '12px 16px', borderTop: '1px solid #f0f0f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginBottom: 12 }}>
          <span>Total</span>
          <span style={{ color: '#1677ff' }}>${total.toFixed(2)}</span>
        </div>
        <Button
          type="primary"
          block
          disabled={items.length === 0}
          onClick={() => navigate('/store/checkout')}
        >
          Checkout →
        </Button>
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <a style={{ color: '#8c8c8c', fontSize: 12, cursor: 'pointer' }}
             onClick={() => navigate('/store')}>
            Continue shopping
          </a>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/store/ProductCard.jsx \
        frontend/src/components/store/CartDrawer.jsx
git commit -m "feat: add ProductCard with out-of-stock badge and CartDrawer with qty controls"
```

---

### Task 8: Frontend — publicOrderService + StorePage

**Files:**
- Create: `frontend/src/services/publicOrderService.js`
- Create: `frontend/src/pages/store/StorePage.jsx`

(You will need to create the `frontend/src/pages/store/` directory — it does not exist yet.)

- [ ] **Step 1: Create publicOrderService.js**

Create `frontend/src/services/publicOrderService.js`:

```js
import axios from 'axios'

const publicApi = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

export const publicOrderService = {
  createOrder: (data) => publicApi.post('/orders/public', data).then(r => r.data),
}
```

- [ ] **Step 2: Create StorePage.jsx**

Create `frontend/src/pages/store/StorePage.jsx`:

```jsx
import React, { useEffect, useState, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Spin, message } from 'antd'
import { productService } from '../../services/productService.js'
import CategoryTabs from '../../components/store/CategoryTabs.jsx'
import ProductCard from '../../components/store/ProductCard.jsx'
import CartDrawer from '../../components/store/CartDrawer.jsx'

export default function StorePage() {
  const { search } = useOutletContext()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState(null)

  useEffect(() => {
    productService.getAll({ size: 100 })
      .then(data => setProducts(data.content ?? []))
      .catch(() => message.error('Failed to load products'))
      .finally(() => setLoading(false))
  }, [])

  const categories = useMemo(() => {
    const seen = new Map()
    products.forEach(p => {
      if (p.categoryId && p.categoryName && !seen.has(p.categoryId)) {
        seen.set(p.categoryId, { id: p.categoryId, name: p.categoryName })
      }
    })
    return Array.from(seen.values())
  }, [products])

  const filtered = useMemo(() => products.filter(p => {
    const matchCat = selectedCategory === null || p.categoryId === selectedCategory
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  }), [products, selectedCategory, search])

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>
  }

  return (
    <div>
      <CategoryTabs
        categories={categories}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />
      <div style={{ display: 'flex' }}>
        <div style={{
          flex: 1,
          padding: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 12,
          alignContent: 'start',
        }}>
          {filtered.map(product => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        <CartDrawer />
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/services/publicOrderService.js \
        frontend/src/pages/store/StorePage.jsx
git commit -m "feat: add publicOrderService and StorePage with category filter + search"
```

---

### Task 9: Frontend — CheckoutPage

**Files:**
- Create: `frontend/src/pages/store/CheckoutPage.jsx`

- [ ] **Step 1: Create CheckoutPage.jsx**

Create `frontend/src/pages/store/CheckoutPage.jsx`:

```jsx
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Form, Input, Radio, Button, Card, Divider, Alert, Typography,
} from 'antd'
import { useCart } from '../../context/CartContext.jsx'
import { publicOrderService } from '../../services/publicOrderService.js'
import KhqrModal from '../../components/payment/KhqrModal.jsx'
import { khqrService } from '../../services/khqrService.js'

const { Title, Text } = Typography

export default function CheckoutPage() {
  const { items, total, clearCart } = useCart()
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [khqrData, setKhqrData] = useState(null)

  if (items.length === 0) {
    navigate('/store')
    return null
  }

  async function handleSubmit(values) {
    setError(null)
    setLoading(true)
    try {
      const resp = await publicOrderService.createOrder({
        customerName: values.customerName,
        customerPhone: values.customerPhone,
        fulfillmentType: values.fulfillmentType,
        deliveryAddress: values.deliveryAddress,
        paymentMethod: values.paymentMethod,
        items: items.map(i => ({ productId: i.productId, quantity: i.quantity })),
      })

      if (values.paymentMethod === 'KHQR') {
        const khqrResp = await khqrService.initiate({
          orderId: resp.orderId,
          currency: 'USD',
          amount: total,
        })
        setKhqrData({
          paymentId: khqrResp.paymentId,
          qrString: khqrResp.qrString,
          expiresAt: khqrResp.expiresAt,
          orderNumber: resp.orderNumber,
        })
      } else {
        clearCart()
        navigate('/store/confirmation', {
          state: { orderNumber: resp.orderNumber, items, total },
        })
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to place order. Please try again.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  function handleKhqrSuccess() {
    clearCart()
    navigate('/store/confirmation', {
      state: { orderNumber: khqrData.orderNumber, items, total, paid: true },
    })
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 24 }}>
      <Title level={3}>Checkout</Title>

      <Card title="Order Summary" style={{ marginBottom: 16 }}>
        {items.map(item => (
          <div key={item.productId}
               style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text>{item.name} × {item.quantity}</Text>
            <Text strong>${(item.unitPrice * item.quantity).toFixed(2)}</Text>
          </div>
        ))}
        <Divider />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Text strong>Total</Text>
          <Text strong style={{ color: '#1677ff' }}>${total.toFixed(2)}</Text>
        </div>
      </Card>

      {error && (
        <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        initialValues={{ fulfillmentType: 'PICKUP', paymentMethod: 'PAY_IN_STORE' }}
      >
        <Form.Item
          name="customerName"
          label="Full Name"
          rules={[{ required: true, message: 'Please enter your name' }]}
        >
          <Input placeholder="Your full name" />
        </Form.Item>

        <Form.Item
          name="customerPhone"
          label="Phone Number"
          rules={[
            { required: true, message: 'Please enter your phone number' },
            { pattern: /^[0-9+\- ]{6,20}$/, message: 'Invalid phone number' },
          ]}
        >
          <Input placeholder="012 345 678" />
        </Form.Item>

        <Form.Item name="fulfillmentType" label="Fulfillment">
          <Radio.Group>
            <Radio.Button value="PICKUP">Pickup</Radio.Button>
            <Radio.Button value="DELIVERY">Delivery</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          noStyle
          shouldUpdate={(prev, cur) => prev.fulfillmentType !== cur.fulfillmentType}
        >
          {({ getFieldValue }) =>
            getFieldValue('fulfillmentType') === 'DELIVERY' && (
              <Form.Item
                name="deliveryAddress"
                label="Delivery Address"
                rules={[{ required: true, message: 'Please enter delivery address' }]}
              >
                <Input.TextArea rows={2} placeholder="Enter delivery address" />
              </Form.Item>
            )
          }
        </Form.Item>

        <Form.Item name="paymentMethod" label="Payment">
          <Radio.Group>
            <Radio.Button value="PAY_IN_STORE">Pay in Store</Radio.Button>
            <Radio.Button value="KHQR">KHQR (ABA)</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={loading}>
            Place Order
          </Button>
          <Button type="link" block style={{ marginTop: 8 }} onClick={() => navigate('/store')}>
            ← Back to Store
          </Button>
        </Form.Item>
      </Form>

      {khqrData && (
        <KhqrModal
          open={!!khqrData}
          paymentId={khqrData.paymentId}
          qrString={khqrData.qrString}
          expiresAt={khqrData.expiresAt}
          currency="USD"
          amount={total}
          onSuccess={handleKhqrSuccess}
          onClose={() => setKhqrData(null)}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/store/CheckoutPage.jsx
git commit -m "feat: add CheckoutPage with guest form, conditional delivery address, KHQR + pay-in-store"
```

---

### Task 10: Frontend — ConfirmationPage + App Routing

**Files:**
- Create: `frontend/src/pages/store/ConfirmationPage.jsx`
- Modify: `frontend/src/App.jsx`

- [ ] **Step 1: Create ConfirmationPage.jsx**

Create `frontend/src/pages/store/ConfirmationPage.jsx`:

```jsx
import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Result, Button, Card, Typography, Divider } from 'antd'
import { CheckCircleOutlined } from '@ant-design/icons'

const { Text } = Typography

export default function ConfirmationPage() {
  const { state } = useLocation()
  const navigate = useNavigate()

  if (!state?.orderNumber) {
    navigate('/store')
    return null
  }

  const { orderNumber, items = [], total = 0, paid = false } = state

  return (
    <div style={{ maxWidth: 500, margin: '0 auto', padding: 24 }}>
      <Result
        icon={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
        title="Order Received!"
        subTitle={
          <>
            <div>Order #{orderNumber}</div>
            {paid
              ? <div style={{ color: '#52c41a', marginTop: 4 }}>Payment confirmed via KHQR</div>
              : <div style={{ color: '#8c8c8c', marginTop: 4 }}>Please complete payment at the store</div>
            }
          </>
        }
      />

      <Card title="Order Summary">
        {items.map(item => (
          <div key={item.productId}
               style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text>{item.name} × {item.quantity}</Text>
            <Text>${(item.unitPrice * item.quantity).toFixed(2)}</Text>
          </div>
        ))}
        <Divider />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Text strong>Total</Text>
          <Text strong style={{ color: '#1677ff' }}>${Number(total).toFixed(2)}</Text>
        </div>
      </Card>

      <Button type="primary" block style={{ marginTop: 16 }} onClick={() => navigate('/store')}>
        Continue Shopping
      </Button>
    </div>
  )
}
```

- [ ] **Step 2: Update App.jsx — add public store routes**

Replace the entire contents of `frontend/src/App.jsx` with:

```jsx
import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { SyncProvider } from './context/SyncContext.jsx'
import MainLayout from './components/common/MainLayout.jsx'
import StoreLayout from './layouts/StoreLayout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import SalesPage from './pages/SalesPage.jsx'
import OrdersPage from './pages/OrdersPage.jsx'
import InventoryPage from './pages/InventoryPage.jsx'
import CustomersPage from './pages/CustomersPage.jsx'
import ReportsPage from './pages/ReportsPage.jsx'
import StorePage from './pages/store/StorePage.jsx'
import CheckoutPage from './pages/store/CheckoutPage.jsx'
import ConfirmationPage from './pages/store/ConfirmationPage.jsx'

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <SyncProvider>
        <Routes>
          {/* Public store — no auth required */}
          <Route path="/store" element={<StoreLayout />}>
            <Route index element={<StorePage />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="confirmation" element={<ConfirmationPage />} />
          </Route>

          {/* Staff app — auth required */}
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="sales" element={<SalesPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </SyncProvider>
    </AuthProvider>
  )
}
```

- [ ] **Step 3: Start frontend and verify end-to-end**

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173/store`:
- Blue navbar with search and cart icon
- Category tabs (populated if products exist in backend)
- Product grid with "+ Add" buttons, out-of-stock badge for 0-stock items

Add a product, open `/store/checkout`:
- Order summary shows the item
- Form with Name, Phone, Fulfillment, Payment
- Selecting Delivery shows address field
- Clicking "Place Order" (with PAY_IN_STORE) redirects to `/store/confirmation`

On confirmation page:
- "Order Received!" with order number
- Items list and total
- "Continue Shopping" returns to `/store`

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/store/ConfirmationPage.jsx \
        frontend/src/App.jsx
git commit -m "feat: add ConfirmationPage and wire /store public routes in App.jsx"
```

---

## Self-Review

**Spec coverage:**
- ✅ `/store`, `/store/checkout`, `/store/confirmation` public routes
- ✅ No login required to browse or order
- ✅ CartContext: useReducer + localStorage, CLEAR_CART after order
- ✅ Category chips from dynamic product data
- ✅ Product grid: responsive, "+ Add" / "In Cart (n)" button states
- ✅ Out-of-stock: red badge + disabled Add button (`stockQuantity <= 0`)
- ✅ Cart drawer: qty +/−, delete, total, Checkout button
- ✅ Checkout: customerName + customerPhone required, phone validation
- ✅ Fulfillment: PICKUP / DELIVERY with conditional address field
- ✅ Payment: PAY_IN_STORE (immediate confirm) + KHQR (KhqrModal reused)
- ✅ Confirmation: order number, item summary, paid/unpaid message
- ✅ Backend: V004 migration (customer_name, customer_phone, delivery_address, fulfillment_type, source, payment_method)
- ✅ Backend: Order entity updated with new fields
- ✅ Backend: stockQuantity on ProductDTO (inventory sum)
- ✅ Backend: GET /api/v1/products public (SecurityConfig)
- ✅ Backend: POST /api/v1/orders/public public (SecurityConfig)
- ✅ Backend: PublicOrderService — stock check, deduction, order creation
- ✅ Backend: 3 tests (happy path, out-of-stock, delivery-without-address)
- ✅ API failure at checkout: inline Alert, cart preserved, retry possible
- ✅ Empty cart redirects back to /store from checkout and confirmation

**Placeholder scan:** No TBDs, TODOs, or vague steps found.

**Type consistency:**
- `CartContext` item shape: `{ productId, name, unitPrice, quantity, categoryName }` — used identically in `CartDrawer`, `CheckoutPage`, `ConfirmationPage` ✅
- `publicOrderService.createOrder()` sends `{ productId, quantity }` per item — matches `PublicOrderItemRequest` DTO ✅
- `PublicOrderResponse`: `{ orderId, orderNumber }` — consumed in `CheckoutPage` as `resp.orderId` / `resp.orderNumber` ✅
- `KhqrModal` props: `open`, `paymentId`, `qrString`, `expiresAt`, `currency`, `amount`, `onSuccess`, `onClose` — matches existing `KhqrModal.jsx` signature ✅
- `khqrService.initiate()` called with `{ orderId, currency, amount }` — matches existing `KhqrInitiateRequest` ✅
