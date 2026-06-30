-- ============================================================
-- V001: Initial Schema
-- ============================================================

-- Locations / Branches
CREATE TABLE locations (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    address     VARCHAR(255),
    phone       VARCHAR(30),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Users
CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    username        VARCHAR(50) NOT NULL UNIQUE,
    email           VARCHAR(100) UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(100),
    role            VARCHAR(20) NOT NULL DEFAULT 'CASHIER', -- ADMIN, MANAGER, CASHIER
    location_id     BIGINT REFERENCES locations(id),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Categories
CREATE TABLE categories (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    description TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Products
CREATE TABLE products (
    id              BIGSERIAL PRIMARY KEY,
    sku             VARCHAR(100) NOT NULL UNIQUE,
    barcode         VARCHAR(100) UNIQUE,
    name            VARCHAR(200) NOT NULL,
    description     TEXT,
    category_id     BIGINT REFERENCES categories(id),
    unit_price      NUMERIC(15, 2) NOT NULL DEFAULT 0,
    cost_price      NUMERIC(15, 2) NOT NULL DEFAULT 0,
    image_url       VARCHAR(500),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Inventory (per location)
CREATE TABLE inventory (
    id                  BIGSERIAL PRIMARY KEY,
    product_id          BIGINT NOT NULL REFERENCES products(id),
    location_id         BIGINT NOT NULL REFERENCES locations(id),
    quantity_on_hand    INTEGER NOT NULL DEFAULT 0,
    reorder_point       INTEGER NOT NULL DEFAULT 0,
    reorder_quantity    INTEGER NOT NULL DEFAULT 0,
    sync_status         VARCHAR(20) NOT NULL DEFAULT 'SYNCED', -- SYNCED, PENDING
    last_updated        TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (product_id, location_id)
);

-- Customers
CREATE TABLE customers (
    id              BIGSERIAL PRIMARY KEY,
    customer_code   VARCHAR(50) UNIQUE,
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(100) UNIQUE,
    phone           VARCHAR(30),
    address         TEXT,
    loyalty_points  INTEGER NOT NULL DEFAULT 0,
    store_credit    NUMERIC(15, 2) NOT NULL DEFAULT 0,
    sync_status     VARCHAR(20) NOT NULL DEFAULT 'SYNCED',
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Orders (online orders)
CREATE TABLE orders (
    id              BIGSERIAL PRIMARY KEY,
    order_number    VARCHAR(50) NOT NULL UNIQUE,
    customer_id     BIGINT REFERENCES customers(id),
    user_id         BIGINT REFERENCES users(id),
    location_id     BIGINT REFERENCES locations(id),
    status          VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING, PROCESSING, COMPLETED, CANCELLED
    subtotal        NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(15, 2) NOT NULL DEFAULT 0,
    notes           TEXT,
    sync_status     VARCHAR(20) NOT NULL DEFAULT 'SYNCED',
    order_date      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Order Items
CREATE TABLE order_items (
    id              BIGSERIAL PRIMARY KEY,
    order_id        BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    quantity        INTEGER NOT NULL DEFAULT 1,
    unit_price      NUMERIC(15, 2) NOT NULL,
    discount        NUMERIC(15, 2) NOT NULL DEFAULT 0,
    line_total      NUMERIC(15, 2) NOT NULL,
    notes           TEXT
);

-- Sales (in-store POS transactions)
CREATE TABLE sales (
    id              BIGSERIAL PRIMARY KEY,
    sale_number     VARCHAR(50) NOT NULL UNIQUE,
    customer_id     BIGINT REFERENCES customers(id),
    user_id         BIGINT NOT NULL REFERENCES users(id),
    location_id     BIGINT NOT NULL REFERENCES locations(id),
    subtotal        NUMERIC(15, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(15, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(15, 2) NOT NULL DEFAULT 0,
    amount_tendered NUMERIC(15, 2),
    change_amount   NUMERIC(15, 2),
    status          VARCHAR(20) NOT NULL DEFAULT 'COMPLETED', -- COMPLETED, VOIDED
    sync_status     VARCHAR(20) NOT NULL DEFAULT 'SYNCED',
    sale_date       TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Sale Items
CREATE TABLE sale_items (
    id          BIGSERIAL PRIMARY KEY,
    sale_id     BIGINT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id  BIGINT NOT NULL REFERENCES products(id),
    quantity    INTEGER NOT NULL DEFAULT 1,
    unit_price  NUMERIC(15, 2) NOT NULL,
    discount    NUMERIC(15, 2) NOT NULL DEFAULT 0,
    line_total  NUMERIC(15, 2) NOT NULL
);

-- Payments
CREATE TABLE payments (
    id                  BIGSERIAL PRIMARY KEY,
    sale_id             BIGINT REFERENCES sales(id),
    order_id            BIGINT REFERENCES orders(id),
    payment_method      VARCHAR(30) NOT NULL, -- CASH, CARD_QR, ONLINE_GATEWAY, STORE_CREDIT
    amount              NUMERIC(15, 2) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'COMPLETED', -- PENDING, COMPLETED, FAILED, REFUNDED
    transaction_ref     VARCHAR(200),
    gateway_response    TEXT,
    sync_status         VARCHAR(20) NOT NULL DEFAULT 'SYNCED',
    created_at          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_inventory_location ON inventory(location_id, product_id);
CREATE INDEX idx_inventory_sync ON inventory(sync_status);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_orders_location_date ON orders(location_id, order_date);
CREATE INDEX idx_orders_sync ON orders(sync_status);
CREATE INDEX idx_sales_location_date ON sales(location_id, sale_date);
CREATE INDEX idx_sales_user ON sales(user_id);
CREATE INDEX idx_sales_sync ON sales(sync_status);
CREATE INDEX idx_payments_sale ON payments(sale_id);
CREATE INDEX idx_payments_order ON payments(order_id);

-- Seed: default location
INSERT INTO locations (name, address) VALUES ('Main Store', 'Head Office');

-- Seed: default admin user (password: admin123 — change in production)
-- BCrypt hash of 'admin123'
INSERT INTO users (username, email, password_hash, full_name, role, location_id)
VALUES ('admin', 'admin@pos2w.com',
        '$2a$10$Q7obiJAVPpnu/5vEpLl7..CoGRWiCPIGqxavizPBO3tbpbQ9/lA1y',
        'System Admin', 'ADMIN', 1);
