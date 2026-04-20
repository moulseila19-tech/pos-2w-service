-- V003: KHQR payment support
ALTER TABLE payments ADD COLUMN currency           VARCHAR(3)   NOT NULL DEFAULT 'USD';
ALTER TABLE payments ADD COLUMN qr_expires_at      TIMESTAMP;
ALTER TABLE payments ADD COLUMN aba_transaction_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN qr_string          TEXT;

CREATE INDEX idx_payments_aba_txn ON payments(aba_transaction_id);
