-- V004: Add guest order fields for public online store
ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS customer_name    VARCHAR(150),
    ADD COLUMN IF NOT EXISTS customer_phone   VARCHAR(30),
    ADD COLUMN IF NOT EXISTS delivery_address TEXT,
    ADD COLUMN IF NOT EXISTS fulfillment_type VARCHAR(20) NOT NULL DEFAULT 'PICKUP',
    ADD COLUMN IF NOT EXISTS source           VARCHAR(20) NOT NULL DEFAULT 'POS',
    ADD COLUMN IF NOT EXISTS payment_method   VARCHAR(30);
