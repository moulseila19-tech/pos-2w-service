-- V006: Booking system
CREATE TABLE staff_schedules (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT NOT NULL REFERENCES users(id),
    location_id  BIGINT NOT NULL REFERENCES locations(id),
    work_date    DATE    NOT NULL,
    start_time   TIME    NOT NULL,
    end_time     TIME    NOT NULL,
    UNIQUE (user_id, work_date)
);

CREATE TABLE bookings (
    id              BIGSERIAL PRIMARY KEY,
    booking_number  VARCHAR(50)  NOT NULL UNIQUE,
    customer_id     BIGINT REFERENCES customers(id),
    location_id     BIGINT NOT NULL REFERENCES locations(id),
    therapist_id    BIGINT REFERENCES users(id),
    product_id      BIGINT NOT NULL REFERENCES products(id),
    start_time      TIMESTAMP NOT NULL,
    end_time        TIMESTAMP NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    notes           TEXT,
    commission_amount NUMERIC(15,2),
    created_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bookings_therapist_time ON bookings(therapist_id, start_time, end_time);
CREATE INDEX idx_bookings_location_date  ON bookings(location_id, start_time);
CREATE INDEX idx_bookings_customer       ON bookings(customer_id);
CREATE INDEX idx_staff_schedules_user    ON staff_schedules(user_id, work_date);
