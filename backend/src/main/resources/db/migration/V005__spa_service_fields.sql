-- V005: Spa service fields on products
ALTER TABLE products
    ADD COLUMN service_type     VARCHAR(20)  NOT NULL DEFAULT 'PRODUCT', -- PRODUCT | SERVICE
    ADD COLUMN duration_minutes INTEGER,                                   -- null for physical products
    ADD COLUMN is_add_on        BOOLEAN      NOT NULL DEFAULT FALSE;

CREATE INDEX idx_products_service_type ON products(service_type);
