# Customer-Facing Online Store Design

**Date:** 2026-04-21
**Status:** Approved

---

## Overview

A public-facing store page at `/store` where customers can browse products, add them to a cart, and place orders online — without needing an account. Orders appear in the staff's Orders dashboard immediately.

---

## Section 1: Architecture & Access

**Approach:** Public routes added to the existing React app (no separate deployment). A new `StoreLayout` wraps three unauthenticated routes:

- `/store` — product browsing + cart drawer
- `/store/checkout` — guest checkout form
- `/store/confirmation` — order confirmation

The existing JWT-protected routes remain unchanged. React Router separates public and protected route trees. No login required for the store.

**New backend endpoint:** `POST /api/v1/orders/public` — accepts guest orders without JWT auth. Spring Security explicitly permits this path. Returns `orderId` and `orderNumber`.

---

## Section 2: UI Layout

**Store Page (`/store`):**
- Blue top navbar: store name, search bar, cart icon with item count badge
- Category chips below navbar (All, + dynamic categories from API)
- 3-column product grid: emoji/image placeholder, name, category, price, "+ Add" button
- Cart drawer pinned to right side, always visible on desktop; toggleable on mobile
- Cart drawer: item list with qty +/− controls, subtotal per item, total, "Checkout →" button

**Checkout Page (`/store/checkout`):**
- Order summary (read-only cart contents)
- Contact form: Full Name (required), Phone (required)
- Fulfillment selector: Pickup / Delivery (delivery shows address field)
- Payment selector: KHQR (ABA) / Pay in-store
- "Place Order" button

**Confirmation Page (`/store/confirmation`):**
- Order number prominently displayed
- Item summary
- Fulfillment details
- "Your order has been received" message
- "Continue Shopping" link back to `/store`

---

## Section 3: Data Flow

**Cart State:**
- Managed by `CartContext` (React Context + `useReducer`)
- Persisted to `localStorage` key `pos2w_cart` — survives page refresh
- Cleared automatically after successful order placement
- Actions: `ADD_ITEM`, `REMOVE_ITEM`, `UPDATE_QTY`, `CLEAR_CART`

**Product Catalog:**
- Fetched from existing `GET /api/v1/products` (public endpoint — already unauthenticated based on SecurityConfig)
- Filtered client-side by selected category
- Search filters client-side by name

**Guest Checkout Flow:**
1. Customer fills name, phone, selects fulfillment + payment
2. Frontend calls `POST /api/v1/orders/public`:
   ```json
   {
     "customerName": "Seila",
     "customerPhone": "012345678",
     "fulfillmentType": "PICKUP" | "DELIVERY",
     "deliveryAddress": "...",
     "paymentMethod": "KHQR" | "PAY_IN_STORE",
     "items": [{ "productId": 1, "quantity": 2 }]
   }
   ```
3. Backend creates order with status `PENDING`, returns `{ orderId, orderNumber }`
4. **If KHQR:** frontend opens `KhqrModal` (reused from SalesPage/OrdersPage) with `orderId`. On payment success, redirect to `/store/confirmation`
5. **If Pay in-store:** redirect immediately to `/store/confirmation`

**Backend — `POST /api/v1/orders/public`:**
- No JWT required (`permitAll` in SecurityConfig)
- Validates stock availability; returns 400 with field errors if any item is out of stock
- Creates `Order` entity with `customerName`, `customerPhone`, `fulfillmentType`, `deliveryAddress`, `source = "ONLINE"`
- Creates `OrderItem` entities from the items array
- Deducts stock from `Product.stockQuantity`
- Returns `{ orderId, orderNumber }`

---

## Section 4: Error Handling

| Scenario | Behavior |
|---|---|
| Product out of stock | Red "Out of Stock" badge on card, "+ Add" button disabled |
| Item goes OOS between add and checkout | Backend returns 400 with which items are unavailable; frontend shows inline error, cart preserved |
| API failure at checkout | Inline error message on checkout page; cart preserved so customer can retry |
| KHQR timeout | KhqrModal shows expiry, stays on checkout page; customer can retry or switch to pay-in-store |
| KHQR cancelled | Same as timeout |
| Network offline | Toast: "You're offline — please check your connection" |
| Invalid phone format | Client-side validation before submit |

---

## Section 5: Components & Files

### New Files

**Frontend:**
- `frontend/src/context/CartContext.jsx` — cart state (Context + useReducer + localStorage)
- `frontend/src/layouts/StoreLayout.jsx` — navbar + cart drawer wrapper
- `frontend/src/components/store/CategoryTabs.jsx` — horizontal scrollable category chips
- `frontend/src/components/store/ProductCard.jsx` — product grid card with "+ Add"
- `frontend/src/components/store/CartDrawer.jsx` — right-side cart panel
- `frontend/src/pages/store/StorePage.jsx` — main store route
- `frontend/src/pages/store/CheckoutPage.jsx` — guest checkout form
- `frontend/src/pages/store/ConfirmationPage.jsx` — order confirmation
- `frontend/src/services/publicOrderService.js` — `POST /api/v1/orders/public`

**Backend:**
- `backend/src/main/java/com/pos2w/dto/PublicOrderRequest.java` — guest order DTO
- `backend/src/main/java/com/pos2w/dto/PublicOrderResponse.java` — `{ orderId, orderNumber }`
- `backend/src/main/java/com/pos2w/service/PublicOrderService.java` — create guest order, deduct stock
- `backend/src/main/java/com/pos2w/controller/PublicOrderController.java` — `POST /api/v1/orders/public`

### Modified Files

**Backend:**
- `backend/src/main/java/com/pos2w/config/SecurityConfig.java` — add `permitAll` for `/api/v1/orders/public` and `/api/v1/products` (GET)
- `backend/src/main/java/com/pos2w/entity/Order.java` — add `customerName`, `customerPhone`, `deliveryAddress`, `source` fields
- `backend/src/main/resources/db/migration/V004__public_order_fields.sql` — migration for new Order columns

**Frontend:**
- `frontend/src/App.jsx` — add `/store`, `/store/checkout`, `/store/confirmation` routes (public, outside auth guard)

---

## Section 6: Out of Scope

- Customer accounts / login
- Order history for customers
- Product images (emoji placeholder only)
- Delivery fee calculation
- Promo codes / discounts
- Stock reservation (optimistic — deducted at order creation)
