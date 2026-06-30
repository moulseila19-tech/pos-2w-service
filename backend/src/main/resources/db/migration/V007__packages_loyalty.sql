-- V007: Packages and loyalty
CREATE TABLE service_packages (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    description     TEXT,
    sessions_included INTEGER NOT NULL,
    bonus_sessions  INTEGER NOT NULL DEFAULT 0,
    price           NUMERIC(15, 2) NOT NULL,
    validity_days   INTEGER,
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
    status              VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    sale_id             BIGINT REFERENCES sales(id)
);

CREATE TABLE loyalty_transactions (
    id              BIGSERIAL PRIMARY KEY,
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    sale_id         BIGINT REFERENCES sales(id),
    points_delta    INTEGER NOT NULL,
    description     VARCHAR(200),
    created_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customer_packages_customer ON customer_packages(customer_id, status);
CREATE INDEX idx_loyalty_transactions_customer ON loyalty_transactions(customer_id);
