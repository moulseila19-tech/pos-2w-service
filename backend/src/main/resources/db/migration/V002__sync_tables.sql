-- ============================================================
-- V002: Sync Queue and Audit Tables
-- ============================================================

-- Sync Queue (offline transaction buffer)
CREATE TABLE sync_queue (
    id                  BIGSERIAL PRIMARY KEY,
    location_id         BIGINT REFERENCES locations(id),
    entity_type         VARCHAR(50) NOT NULL,  -- SALE, ORDER, PAYMENT, CUSTOMER, INVENTORY
    entity_id           BIGINT,
    operation           VARCHAR(10) NOT NULL,   -- CREATE, UPDATE, DELETE
    payload             JSONB NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, SYNCED, FAILED
    attempt_count       INTEGER NOT NULL DEFAULT 0,
    last_error          TEXT,
    created_at          TIMESTAMP NOT NULL DEFAULT NOW(),
    synced_at           TIMESTAMP
);

-- Sync Log (audit trail)
CREATE TABLE sync_log (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT REFERENCES users(id),
    location_id         BIGINT REFERENCES locations(id),
    entity_type         VARCHAR(50) NOT NULL,
    entity_id           BIGINT,
    operation           VARCHAR(10) NOT NULL,
    status              VARCHAR(20) NOT NULL,
    conflict_detected   BOOLEAN NOT NULL DEFAULT FALSE,
    resolution          VARCHAR(50),
    created_at          TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Refresh Tokens
CREATE TABLE refresh_tokens (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token       VARCHAR(500) NOT NULL UNIQUE,
    expires_at  TIMESTAMP NOT NULL,
    revoked     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_sync_queue_status ON sync_queue(status, location_id);
CREATE INDEX idx_sync_queue_entity ON sync_queue(entity_type, entity_id);
CREATE INDEX idx_sync_log_location ON sync_log(location_id, created_at);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_token ON refresh_tokens(token);
