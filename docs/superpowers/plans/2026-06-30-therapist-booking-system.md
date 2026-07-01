# Therapist & Booking System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a THERAPIST user role, staff availability schedules, and a full appointment/booking system with double-booking prevention.

**Architecture:** New `bookings` and `staff_schedules` tables. `BookingService` enforces no-overlap on therapist time slots. REST API under `/api/v1/bookings`. Frontend adds a `BookingsPage` with a day-view calendar and a `NewBookingModal`. Depends on Plan 1 (spa-service-extensions) being applied — `products.duration_minutes` must exist.

**Tech Stack:** Flyway SQL, Spring Boot 3.2 / Java 17 / Lombok / Spring Data JPA, React 18 + Ant Design 5, JUnit 5 + Mockito.

## Global Constraints

- Flyway migration: `V006__booking_system.sql`
- Java package root: `com.pos2w`
- THERAPIST role added alongside existing ADMIN / MANAGER / CASHIER
- Booking `status` values: `SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`
- No-overlap check: a therapist cannot have two bookings whose time windows intersect at the same location
- Plan 1 (V005) must be applied before this plan

---

## File Map

| Action | File |
|--------|------|
| Create | `backend/src/main/resources/db/migration/V006__booking_system.sql` |
| Create | `backend/src/main/java/com/pos2w/entity/Booking.java` |
| Create | `backend/src/main/java/com/pos2w/entity/StaffSchedule.java` |
| Create | `backend/src/main/java/com/pos2w/dto/BookingDTO.java` |
| Create | `backend/src/main/java/com/pos2w/dto/StaffScheduleDTO.java` |
| Create | `backend/src/main/java/com/pos2w/repository/BookingRepository.java` |
| Create | `backend/src/main/java/com/pos2w/repository/StaffScheduleRepository.java` |
| Create | `backend/src/main/java/com/pos2w/service/BookingService.java` |
| Create | `backend/src/main/java/com/pos2w/controller/BookingController.java` |
| Create | `backend/src/test/java/com/pos2w/service/BookingServiceTest.java` |
| Create | `frontend/src/pages/BookingsPage.jsx` |
| Create | `frontend/src/components/booking/NewBookingModal.jsx` |
| Modify | `frontend/src/App.jsx` (add /bookings route) |
| Modify | `frontend/src/components/common/MainLayout.jsx` (add Bookings nav item) |
| Modify | `backend/src/main/java/com/pos2w/config/SecurityConfig.java` (permit booking endpoints for ADMIN/MANAGER/THERAPIST) |

---

### Task 1: DB Migration — Bookings & Staff Schedules

**Files:**
- Create: `backend/src/main/resources/db/migration/V006__booking_system.sql`

**Interfaces:**
- Produces: `bookings` table, `staff_schedules` table

- [ ] **Step 1: Write migration**

```sql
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
```

Save to `backend/src/main/resources/db/migration/V006__booking_system.sql`.

- [ ] **Step 2: Start backend to run migration**

```bash
cd backend && mvn spring-boot:run -q
```

Expected: Flyway log — `Successfully applied 1 migration to schema "public" (V006)`. Then `Ctrl+C`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/main/resources/db/migration/V006__booking_system.sql
git commit -m "feat: add bookings and staff_schedules tables"
```

---

### Task 2: Booking Entity & Repository

**Files:**
- Create: `backend/src/main/java/com/pos2w/entity/Booking.java`
- Create: `backend/src/main/java/com/pos2w/entity/StaffSchedule.java`
- Create: `backend/src/main/java/com/pos2w/repository/BookingRepository.java`
- Create: `backend/src/main/java/com/pos2w/repository/StaffScheduleRepository.java`

**Interfaces:**
- Produces: `BookingRepository.findOverlappingBookings(therapistId, start, end, excludeId)` — used by BookingService double-booking check

- [ ] **Step 1: Create Booking entity**

Create `backend/src/main/java/com/pos2w/entity/Booking.java`:

```java
package com.pos2w.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "bookings")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String bookingNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id", nullable = false)
    private Location location;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "therapist_id")
    private User therapist;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(nullable = false)
    private LocalDateTime startTime;

    @Column(nullable = false)
    private LocalDateTime endTime;

    @Column(nullable = false, length = 20)
    private String status = "SCHEDULED";

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(precision = 15, scale = 2)
    private BigDecimal commissionAmount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
```

- [ ] **Step 2: Create StaffSchedule entity**

Create `backend/src/main/java/com/pos2w/entity/StaffSchedule.java`:

```java
package com.pos2w.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(name = "staff_schedules", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "work_date"}))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StaffSchedule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id", nullable = false)
    private Location location;

    @Column(nullable = false)
    private LocalDate workDate;

    @Column(nullable = false)
    private LocalTime startTime;

    @Column(nullable = false)
    private LocalTime endTime;
}
```

- [ ] **Step 3: Create BookingRepository**

Create `backend/src/main/java/com/pos2w/repository/BookingRepository.java`:

```java
package com.pos2w.repository;

import com.pos2w.entity.Booking;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface BookingRepository extends JpaRepository<Booking, Long> {

    Page<Booking> findByLocationIdAndStartTimeBetween(
            Long locationId, LocalDateTime from, LocalDateTime to, Pageable pageable);

    List<Booking> findByLocationIdAndStartTimeBetween(
            Long locationId, LocalDateTime from, LocalDateTime to);

    // Returns bookings that overlap [start, end) for a therapist, excluding a specific booking ID
    // Overlap condition: existing.start < newEnd AND existing.end > newStart
    @Query("""
        SELECT b FROM Booking b
        WHERE b.therapist.id = :therapistId
          AND b.status NOT IN ('CANCELLED', 'NO_SHOW')
          AND b.startTime < :end
          AND b.endTime > :start
          AND (:excludeId IS NULL OR b.id <> :excludeId)
        """)
    List<Booking> findOverlappingBookings(
            @Param("therapistId") Long therapistId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            @Param("excludeId") Long excludeId);
}
```

- [ ] **Step 4: Create StaffScheduleRepository**

Create `backend/src/main/java/com/pos2w/repository/StaffScheduleRepository.java`:

```java
package com.pos2w.repository;

import com.pos2w.entity.StaffSchedule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface StaffScheduleRepository extends JpaRepository<StaffSchedule, Long> {

    List<StaffSchedule> findByUserIdAndWorkDateBetween(Long userId, LocalDate from, LocalDate to);

    List<StaffSchedule> findByLocationIdAndWorkDate(Long locationId, LocalDate date);

    Optional<StaffSchedule> findByUserIdAndWorkDate(Long userId, LocalDate workDate);
}
```

- [ ] **Step 5: Compile check**

```bash
cd backend && mvn compile -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/main/java/com/pos2w/entity/Booking.java \
        backend/src/main/java/com/pos2w/entity/StaffSchedule.java \
        backend/src/main/java/com/pos2w/repository/BookingRepository.java \
        backend/src/main/java/com/pos2w/repository/StaffScheduleRepository.java
git commit -m "feat: add Booking and StaffSchedule entities and repositories"
```

---

### Task 3: BookingDTO

**Files:**
- Create: `backend/src/main/java/com/pos2w/dto/BookingDTO.java`
- Create: `backend/src/main/java/com/pos2w/dto/StaffScheduleDTO.java`

**Interfaces:**
- Produces: `BookingDTO` — consumed by `BookingService` and `BookingController`

- [ ] **Step 1: Create BookingDTO**

Create `backend/src/main/java/com/pos2w/dto/BookingDTO.java`:

```java
package com.pos2w.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
public class BookingDTO {
    private Long id;
    private String bookingNumber;

    private Long customerId;
    private String customerName;
    private String customerPhone;

    @NotNull
    private Long locationId;
    private String locationName;

    private Long therapistId;
    private String therapistName;

    @NotNull
    private Long productId;
    private String productName;
    private Integer durationMinutes;

    @NotNull
    private LocalDateTime startTime;
    private LocalDateTime endTime; // computed from startTime + durationMinutes on write

    private String status;
    private String notes;
    private BigDecimal commissionAmount;

    private LocalDateTime createdAt;
}
```

- [ ] **Step 2: Create StaffScheduleDTO**

Create `backend/src/main/java/com/pos2w/dto/StaffScheduleDTO.java`:

```java
package com.pos2w.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;
import java.time.LocalTime;

@Data
public class StaffScheduleDTO {
    private Long id;

    @NotNull
    private Long userId;
    private String staffName;

    @NotNull
    private Long locationId;

    @NotNull
    private LocalDate workDate;

    @NotNull
    private LocalTime startTime;

    @NotNull
    private LocalTime endTime;
}
```

- [ ] **Step 3: Compile check**

```bash
cd backend && mvn compile -q
```

Expected: `BUILD SUCCESS`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/dto/BookingDTO.java \
        backend/src/main/java/com/pos2w/dto/StaffScheduleDTO.java
git commit -m "feat: add BookingDTO and StaffScheduleDTO"
```

---

### Task 4: BookingService with Double-Booking Prevention

**Files:**
- Create: `backend/src/main/java/com/pos2w/service/BookingService.java`
- Create: `backend/src/test/java/com/pos2w/service/BookingServiceTest.java`

**Interfaces:**
- Consumes: `BookingRepository.findOverlappingBookings()`, `Product.durationMinutes`, `BookingDTO`
- Produces: `BookingService.create(BookingDTO, String username)`, `BookingService.updateStatus(Long id, String status)`, `BookingService.getByLocation(Long locationId, LocalDate date, Pageable)`

- [ ] **Step 1: Write failing tests**

Create `backend/src/test/java/com/pos2w/service/BookingServiceTest.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.BookingDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingServiceTest {

    @Mock BookingRepository bookingRepository;
    @Mock ProductRepository productRepository;
    @Mock CustomerRepository customerRepository;
    @Mock UserRepository userRepository;
    @Mock LocationRepository locationRepository;
    @Mock StaffScheduleRepository staffScheduleRepository;

    @InjectMocks BookingService service;

    private User makeTherapist(Long id) {
        User u = new User();
        u.setId(id);
        u.setFullName("Therapist One");
        u.setRole("THERAPIST");
        return u;
    }

    private Product makeService(Long id, int durationMins) {
        Product p = new Product();
        p.setId(id);
        p.setName("Swedish Massage");
        p.setServiceType("SERVICE");
        p.setDurationMinutes(durationMins);
        p.setUnitPrice(new BigDecimal("30.00"));
        return p;
    }

    private Location makeLocation(Long id) {
        Location l = new Location();
        l.setId(id);
        l.setName("Main Store");
        return l;
    }

    @Test
    void create_noConflict_savesBookingWithEndTime() {
        LocalDateTime start = LocalDateTime.of(2026, 7, 1, 10, 0);

        BookingDTO dto = new BookingDTO();
        dto.setLocationId(1L);
        dto.setTherapistId(2L);
        dto.setProductId(3L);
        dto.setStartTime(start);

        User creator = new User(); creator.setId(10L); creator.setFullName("Admin");
        creator.setLocation(makeLocation(1L));

        when(userRepository.findByUsernameAndIsActiveTrue("admin")).thenReturn(Optional.of(creator));
        when(locationRepository.findById(1L)).thenReturn(Optional.of(makeLocation(1L)));
        when(productRepository.findById(3L)).thenReturn(Optional.of(makeService(3L, 60)));
        when(userRepository.findById(2L)).thenReturn(Optional.of(makeTherapist(2L)));
        when(bookingRepository.findOverlappingBookings(eq(2L), any(), any(), isNull()))
                .thenReturn(List.of()); // no conflicts

        Booking saved = new Booking();
        saved.setId(99L);
        saved.setBookingNumber("B-20260701100000-001");
        saved.setStartTime(start);
        saved.setEndTime(start.plusMinutes(60));
        saved.setProduct(makeService(3L, 60));
        saved.setTherapist(makeTherapist(2L));
        saved.setLocation(makeLocation(1L));
        saved.setStatus("SCHEDULED");

        when(bookingRepository.save(any())).thenReturn(saved);

        BookingDTO result = service.create(dto, "admin");

        assertThat(result.getEndTime()).isEqualTo(start.plusMinutes(60));
        assertThat(result.getStatus()).isEqualTo("SCHEDULED");
    }

    @Test
    void create_therapistDoubleBooked_throwsIllegalState() {
        LocalDateTime start = LocalDateTime.of(2026, 7, 1, 10, 30);

        BookingDTO dto = new BookingDTO();
        dto.setLocationId(1L);
        dto.setTherapistId(2L);
        dto.setProductId(3L);
        dto.setStartTime(start);

        User creator = new User(); creator.setId(10L);
        creator.setLocation(makeLocation(1L));

        when(userRepository.findByUsernameAndIsActiveTrue("admin")).thenReturn(Optional.of(creator));
        when(locationRepository.findById(1L)).thenReturn(Optional.of(makeLocation(1L)));
        when(productRepository.findById(3L)).thenReturn(Optional.of(makeService(3L, 60)));
        when(userRepository.findById(2L)).thenReturn(Optional.of(makeTherapist(2L)));

        Booking conflict = new Booking();
        conflict.setId(50L);
        when(bookingRepository.findOverlappingBookings(eq(2L), any(), any(), isNull()))
                .thenReturn(List.of(conflict));

        assertThatThrownBy(() -> service.create(dto, "admin"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Therapist is not available");
    }

    @Test
    void create_noTherapist_savesBookingWithoutTherapist() {
        LocalDateTime start = LocalDateTime.of(2026, 7, 1, 14, 0);

        BookingDTO dto = new BookingDTO();
        dto.setLocationId(1L);
        dto.setTherapistId(null); // walk-in, assign therapist later
        dto.setProductId(3L);
        dto.setStartTime(start);

        User creator = new User(); creator.setId(10L);
        creator.setLocation(makeLocation(1L));

        when(userRepository.findByUsernameAndIsActiveTrue("admin")).thenReturn(Optional.of(creator));
        when(locationRepository.findById(1L)).thenReturn(Optional.of(makeLocation(1L)));
        when(productRepository.findById(3L)).thenReturn(Optional.of(makeService(3L, 90)));

        Booking saved = new Booking();
        saved.setId(100L);
        saved.setBookingNumber("B-20260701140000-002");
        saved.setStartTime(start);
        saved.setEndTime(start.plusMinutes(90));
        saved.setProduct(makeService(3L, 90));
        saved.setLocation(makeLocation(1L));
        saved.setStatus("SCHEDULED");

        when(bookingRepository.save(any())).thenReturn(saved);

        BookingDTO result = service.create(dto, "admin");

        assertThat(result.getTherapistId()).isNull();
        assertThat(result.getEndTime()).isEqualTo(start.plusMinutes(90));
        verify(bookingRepository, never()).findOverlappingBookings(any(), any(), any(), any());
    }

    @Test
    void updateStatus_validTransition_updatesStatus() {
        Booking booking = new Booking();
        booking.setId(1L);
        booking.setStatus("SCHEDULED");
        booking.setProduct(makeService(3L, 60));
        booking.setLocation(makeLocation(1L));

        when(bookingRepository.findById(1L)).thenReturn(Optional.of(booking));
        when(bookingRepository.save(any())).thenReturn(booking);

        BookingDTO result = service.updateStatus(1L, "IN_PROGRESS");

        assertThat(result.getStatus()).isEqualTo("IN_PROGRESS");
    }
}
```

- [ ] **Step 2: Run tests — expect compile failure**

```bash
cd backend && mvn test -Dtest=BookingServiceTest -q 2>&1 | tail -10
```

Expected: Compilation error — `BookingService` does not exist.

- [ ] **Step 3: Create BookingService**

Create `backend/src/main/java/com/pos2w/service/BookingService.java`:

```java
package com.pos2w.service;

import com.pos2w.dto.BookingDTO;
import com.pos2w.dto.StaffScheduleDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
@RequiredArgsConstructor
public class BookingService {

    private final BookingRepository bookingRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final UserRepository userRepository;
    private final LocationRepository locationRepository;
    private final StaffScheduleRepository staffScheduleRepository;

    @Transactional
    public BookingDTO create(BookingDTO dto, String username) {
        User creator = userRepository.findByUsernameAndIsActiveTrue(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));

        Long locationId = dto.getLocationId() != null ? dto.getLocationId()
                : (creator.getLocation() != null ? creator.getLocation().getId() : null);
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new ResourceNotFoundException("Location", locationId));

        Product product = productRepository.findById(dto.getProductId())
                .orElseThrow(() -> new ResourceNotFoundException("Product", dto.getProductId()));

        int duration = product.getDurationMinutes() != null ? product.getDurationMinutes() : 60;
        LocalDateTime start = dto.getStartTime();
        LocalDateTime end = start.plusMinutes(duration);

        Booking booking = new Booking();
        booking.setBookingNumber(generateBookingNumber());
        booking.setLocation(location);
        booking.setProduct(product);
        booking.setStartTime(start);
        booking.setEndTime(end);
        booking.setNotes(dto.getNotes());
        booking.setCreatedBy(creator);

        if (dto.getCustomerId() != null) {
            customerRepository.findById(dto.getCustomerId()).ifPresent(booking::setCustomer);
        }

        if (dto.getTherapistId() != null) {
            User therapist = userRepository.findById(dto.getTherapistId())
                    .orElseThrow(() -> new ResourceNotFoundException("Therapist", dto.getTherapistId()));
            List<Booking> conflicts = bookingRepository.findOverlappingBookings(
                    therapist.getId(), start, end, null);
            if (!conflicts.isEmpty()) {
                throw new IllegalStateException(
                        "Therapist is not available during " + start + " – " + end);
            }
            booking.setTherapist(therapist);
        }

        return toDTO(bookingRepository.save(booking));
    }

    @Transactional
    public BookingDTO updateStatus(Long id, String status) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking", id));
        booking.setStatus(status);
        return toDTO(bookingRepository.save(booking));
    }

    public Page<BookingDTO> getByLocation(Long locationId, LocalDate date, Pageable pageable) {
        LocalDateTime start = date.atStartOfDay();
        LocalDateTime end = date.atTime(23, 59, 59);
        return bookingRepository.findByLocationIdAndStartTimeBetween(locationId, start, end, pageable)
                .map(this::toDTO);
    }

    public BookingDTO getById(Long id) {
        return toDTO(bookingRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking", id)));
    }

    @Transactional
    public List<StaffScheduleDTO> saveSchedule(StaffScheduleDTO dto) {
        User staff = userRepository.findById(dto.getUserId())
                .orElseThrow(() -> new ResourceNotFoundException("User", dto.getUserId()));
        Location location = locationRepository.findById(dto.getLocationId())
                .orElseThrow(() -> new ResourceNotFoundException("Location", dto.getLocationId()));

        StaffSchedule schedule = staffScheduleRepository
                .findByUserIdAndWorkDate(dto.getUserId(), dto.getWorkDate())
                .orElse(new StaffSchedule());
        schedule.setUser(staff);
        schedule.setLocation(location);
        schedule.setWorkDate(dto.getWorkDate());
        schedule.setStartTime(dto.getStartTime());
        schedule.setEndTime(dto.getEndTime());
        staffScheduleRepository.save(schedule);

        return staffScheduleRepository
                .findByLocationIdAndWorkDate(location.getId(), dto.getWorkDate())
                .stream().map(this::toScheduleDTO).toList();
    }

    private String generateBookingNumber() {
        return "B-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + "-" + (int) (Math.random() * 1000);
    }

    private BookingDTO toDTO(Booking b) {
        BookingDTO dto = new BookingDTO();
        dto.setId(b.getId());
        dto.setBookingNumber(b.getBookingNumber());
        dto.setStartTime(b.getStartTime());
        dto.setEndTime(b.getEndTime());
        dto.setStatus(b.getStatus());
        dto.setNotes(b.getNotes());
        dto.setCommissionAmount(b.getCommissionAmount());
        dto.setCreatedAt(b.getCreatedAt());
        if (b.getLocation() != null) {
            dto.setLocationId(b.getLocation().getId());
            dto.setLocationName(b.getLocation().getName());
        }
        if (b.getProduct() != null) {
            dto.setProductId(b.getProduct().getId());
            dto.setProductName(b.getProduct().getName());
            dto.setDurationMinutes(b.getProduct().getDurationMinutes());
        }
        if (b.getTherapist() != null) {
            dto.setTherapistId(b.getTherapist().getId());
            dto.setTherapistName(b.getTherapist().getFullName());
        }
        if (b.getCustomer() != null) {
            dto.setCustomerId(b.getCustomer().getId());
            dto.setCustomerName(b.getCustomer().getFullName());
            dto.setCustomerPhone(b.getCustomer().getPhone());
        }
        return dto;
    }

    private StaffScheduleDTO toScheduleDTO(StaffSchedule s) {
        StaffScheduleDTO dto = new StaffScheduleDTO();
        dto.setId(s.getId());
        dto.setUserId(s.getUser().getId());
        dto.setStaffName(s.getUser().getFullName());
        dto.setLocationId(s.getLocation().getId());
        dto.setWorkDate(s.getWorkDate());
        dto.setStartTime(s.getStartTime());
        dto.setEndTime(s.getEndTime());
        return dto;
    }
}
```

- [ ] **Step 4: Run tests — expect pass**

```bash
cd backend && mvn test -Dtest=BookingServiceTest -q
```

Expected: `Tests run: 4, Failures: 0, Errors: 0`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/service/BookingService.java \
        backend/src/test/java/com/pos2w/service/BookingServiceTest.java
git commit -m "feat: add BookingService with double-booking prevention"
```

---

### Task 5: BookingController & Security Config

**Files:**
- Create: `backend/src/main/java/com/pos2w/controller/BookingController.java`
- Modify: `backend/src/main/java/com/pos2w/config/SecurityConfig.java`

**Interfaces:**
- Produces: `GET /api/v1/bookings?locationId=&date=`, `POST /api/v1/bookings`, `PATCH /api/v1/bookings/{id}/status`, `POST /api/v1/bookings/schedules`

- [ ] **Step 1: Create BookingController**

Create `backend/src/main/java/com/pos2w/controller/BookingController.java`:

```java
package com.pos2w.controller;

import com.pos2w.dto.BookingDTO;
import com.pos2w.dto.StaffScheduleDTO;
import com.pos2w.service.BookingService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/bookings")
@RequiredArgsConstructor
public class BookingController {

    private final BookingService bookingService;

    @GetMapping
    public ResponseEntity<Page<BookingDTO>> getByLocation(
            @RequestParam Long locationId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Pageable pageable) {
        LocalDate day = date != null ? date : LocalDate.now();
        return ResponseEntity.ok(bookingService.getByLocation(locationId, day, pageable));
    }

    @GetMapping("/{id}")
    public ResponseEntity<BookingDTO> getById(@PathVariable Long id) {
        return ResponseEntity.ok(bookingService.getById(id));
    }

    @PostMapping
    public ResponseEntity<BookingDTO> create(
            @Valid @RequestBody BookingDTO dto,
            @AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(bookingService.create(dto, userDetails.getUsername()));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<BookingDTO> updateStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(bookingService.updateStatus(id, body.get("status")));
    }

    @PostMapping("/schedules")
    public ResponseEntity<List<StaffScheduleDTO>> saveSchedule(
            @Valid @RequestBody StaffScheduleDTO dto) {
        return ResponseEntity.ok(bookingService.saveSchedule(dto));
    }
}
```

- [ ] **Step 2: Permit booking endpoints in SecurityConfig**

In `backend/src/main/java/com/pos2w/config/SecurityConfig.java`, find the `.requestMatchers` chain and add booking endpoints to the authenticated block (they should already be caught by the catch-all authenticated rule, but add explicitly for clarity):

```java
// Booking endpoints — accessible by authenticated users
.requestMatchers("/api/v1/bookings/**").authenticated()
```

This line goes before the catch-all `.anyRequest().authenticated()`.

- [ ] **Step 3: Full backend test suite**

```bash
cd backend && mvn test -q
```

Expected: All tests pass, `BUILD SUCCESS`.

- [ ] **Step 4: Commit**

```bash
git add backend/src/main/java/com/pos2w/controller/BookingController.java \
        backend/src/main/java/com/pos2w/config/SecurityConfig.java
git commit -m "feat: add BookingController REST endpoints"
```

---

### Task 6: Frontend — BookingsPage & NewBookingModal

**Files:**
- Create: `frontend/src/pages/BookingsPage.jsx`
- Create: `frontend/src/components/booking/NewBookingModal.jsx`
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/components/common/MainLayout.jsx`

**Interfaces:**
- Consumes: `GET /api/v1/bookings`, `POST /api/v1/bookings`, `PATCH /api/v1/bookings/{id}/status`
- Consumes: `GET /api/v1/products?search=` (to populate service selector, filter SERVICE type)

- [ ] **Step 1: Create NewBookingModal**

Create `frontend/src/components/booking/NewBookingModal.jsx`:

```jsx
import { useState, useEffect } from 'react';
import { Modal, Form, Select, DatePicker, TimePicker, Input, Button, message } from 'antd';
import axios from 'axios';
import dayjs from 'dayjs';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';

export default function NewBookingModal({ open, locationId, onClose, onCreated }) {
  const [form] = Form.useForm();
  const [services, setServices] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const token = localStorage.getItem('accessToken');
    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      axios.get(`${API}/api/v1/products?size=200`, { headers }),
      axios.get(`${API}/api/v1/users?role=THERAPIST&size=100`, { headers }).catch(() => ({ data: { content: [] } })),
      axios.get(`${API}/api/v1/customers?size=200`, { headers }),
    ]).then(([prodRes, therapistRes, custRes]) => {
      setServices((prodRes.data.content || []).filter(p => p.serviceType === 'SERVICE'));
      setTherapists(therapistRes.data.content || []);
      setCustomers(custRes.data.content || []);
    });
  }, [open]);

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const startTime = dayjs(values.date.format('YYYY-MM-DD') + 'T' + values.time.format('HH:mm:ss'));
      await axios.post(`${API}/api/v1/bookings`, {
        locationId,
        productId: values.productId,
        therapistId: values.therapistId || null,
        customerId: values.customerId || null,
        startTime: startTime.format('YYYY-MM-DDTHH:mm:ss'),
        notes: values.notes,
      }, { headers: { Authorization: `Bearer ${token}` } });
      message.success('Booking created');
      form.resetFields();
      onCreated();
      onClose();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to create booking');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title="New Booking" open={open} onCancel={onClose} footer={null} width={480}>
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item name="productId" label="Service" rules={[{ required: true }]}>
          <Select placeholder="Select service" showSearch
            filterOption={(input, opt) => opt.label.toLowerCase().includes(input.toLowerCase())}
            options={services.map(s => ({ value: s.id, label: `${s.name} (${s.durationMinutes} min)` }))} />
        </Form.Item>
        <Form.Item name="therapistId" label="Therapist (optional)">
          <Select placeholder="Assign later" allowClear
            options={therapists.map(t => ({ value: t.id, label: t.fullName }))} />
        </Form.Item>
        <Form.Item name="customerId" label="Customer (optional)">
          <Select placeholder="Walk-in" allowClear showSearch
            filterOption={(input, opt) => opt.label.toLowerCase().includes(input.toLowerCase())}
            options={customers.map(c => ({ value: c.id, label: `${c.fullName} ${c.phone || ''}` }))} />
        </Form.Item>
        <Form.Item name="date" label="Date" rules={[{ required: true }]}>
          <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
        </Form.Item>
        <Form.Item name="time" label="Start Time" rules={[{ required: true }]}>
          <TimePicker style={{ width: '100%' }} format="HH:mm" minuteStep={15} />
        </Form.Item>
        <Form.Item name="notes" label="Notes">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>Create Booking</Button>
        </Form.Item>
      </Form>
    </Modal>
  );
}
```

- [ ] **Step 2: Create BookingsPage**

Create `frontend/src/pages/BookingsPage.jsx`:

```jsx
import { useState, useEffect, useCallback } from 'react';
import { Table, Button, Tag, DatePicker, Select, Space, Typography, Dropdown, message } from 'antd';
import { PlusOutlined, MoreOutlined } from '@ant-design/icons';
import axios from 'axios';
import dayjs from 'dayjs';
import NewBookingModal from '../components/booking/NewBookingModal';

const { Title } = Typography;
const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';

const STATUS_COLORS = {
  SCHEDULED: 'blue',
  IN_PROGRESS: 'orange',
  COMPLETED: 'green',
  CANCELLED: 'red',
  NO_SHOW: 'default',
};

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [date, setDate] = useState(dayjs());
  const [locationId] = useState(1); // TODO: from auth context when multi-location UI is built
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await axios.get(`${API}/api/v1/bookings`, {
        params: { locationId, date: date.format('YYYY-MM-DD'), size: 100 },
        headers: { Authorization: `Bearer ${token}` },
      });
      setBookings(res.data.content || []);
    } catch {
      message.error('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [date, locationId]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id, status) => {
    const token = localStorage.getItem('accessToken');
    await axios.patch(`${API}/api/v1/bookings/${id}/status`,
      { status }, { headers: { Authorization: `Bearer ${token}` } });
    load();
  };

  const columns = [
    { title: 'Booking #', dataIndex: 'bookingNumber', width: 160 },
    { title: 'Customer', dataIndex: 'customerName', render: v => v || 'Walk-in' },
    { title: 'Service', dataIndex: 'productName' },
    { title: 'Therapist', dataIndex: 'therapistName', render: v => v || '—' },
    {
      title: 'Time',
      render: (_, r) =>
        `${dayjs(r.startTime).format('HH:mm')} – ${dayjs(r.endTime).format('HH:mm')}`,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      render: s => <Tag color={STATUS_COLORS[s] || 'default'}>{s}</Tag>,
    },
    {
      title: 'Actions',
      render: (_, r) => (
        <Dropdown menu={{
          items: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']
            .filter(s => s !== r.status)
            .map(s => ({ key: s, label: s, onClick: () => updateStatus(r.id, s) })),
        }}>
          <Button icon={<MoreOutlined />} size="small" />
        </Dropdown>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>Bookings</Title>
        <Space>
          <DatePicker value={date} onChange={setDate} allowClear={false} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            New Booking
          </Button>
        </Space>
      </div>
      <Table
        rowKey="id"
        dataSource={bookings}
        columns={columns}
        loading={loading}
        pagination={false}
      />
      <NewBookingModal
        open={modalOpen}
        locationId={locationId}
        onClose={() => setModalOpen(false)}
        onCreated={load}
      />
    </div>
  );
}
```

- [ ] **Step 3: Add /bookings route to App.jsx**

In `frontend/src/App.jsx`, find where other protected routes (like `/sales`, `/inventory`) are defined and add:

```jsx
import BookingsPage from './pages/BookingsPage';
// ...inside the authenticated route tree:
<Route path="/bookings" element={<BookingsPage />} />
```

- [ ] **Step 4: Add Bookings nav item to MainLayout**

In `frontend/src/components/common/MainLayout.jsx`, find the `items` array for the sidebar menu and add:

```jsx
{ key: '/bookings', icon: <CalendarOutlined />, label: <Link to="/bookings">Bookings</Link> },
```

Add `CalendarOutlined` to the `@ant-design/icons` import.

- [ ] **Step 5: Manual smoke test**

Start both servers. Navigate to `/bookings`. Verify:
1. Date picker defaults to today.
2. "New Booking" button opens modal.
3. Service dropdown lists only SERVICE-type products.
4. Submitting creates a booking, which appears in the table.
5. Status dropdown updates booking status.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/pages/BookingsPage.jsx \
        frontend/src/components/booking/NewBookingModal.jsx \
        frontend/src/App.jsx \
        frontend/src/components/common/MainLayout.jsx
git commit -m "feat: add BookingsPage and NewBookingModal"
```

---

### Task 7: Users API — Expose Therapist Role Filtering

The `NewBookingModal` calls `GET /api/v1/users?role=THERAPIST`. This endpoint likely doesn't exist yet.

**Files:**
- Create: `backend/src/main/java/com/pos2w/dto/UserDTO.java`
- Create: `backend/src/main/java/com/pos2w/controller/UserController.java`

- [ ] **Step 1: Create UserDTO**

Create `backend/src/main/java/com/pos2w/dto/UserDTO.java`:

```java
package com.pos2w.dto;

import lombok.Data;

@Data
public class UserDTO {
    private Long id;
    private String username;
    private String fullName;
    private String email;
    private String role;
    private Long locationId;
    private String locationName;
    private Boolean isActive;
}
```

- [ ] **Step 2: Add query method to UserRepository**

In `backend/src/main/java/com/pos2w/repository/UserRepository.java`, add:

```java
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

Page<User> findByRoleAndIsActiveTrue(String role, Pageable pageable);
Page<User> findByIsActiveTrue(Pageable pageable);
```

- [ ] **Step 3: Create UserController**

Create `backend/src/main/java/com/pos2w/controller/UserController.java`:

```java
package com.pos2w.controller;

import com.pos2w.dto.UserDTO;
import com.pos2w.entity.User;
import com.pos2w.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<Page<UserDTO>> list(
            @RequestParam(required = false) String role,
            Pageable pageable) {
        Page<User> users = (role != null && !role.isBlank())
                ? userRepository.findByRoleAndIsActiveTrue(role, pageable)
                : userRepository.findByIsActiveTrue(pageable);
        return ResponseEntity.ok(users.map(this::toDTO));
    }

    private UserDTO toDTO(User u) {
        UserDTO dto = new UserDTO();
        dto.setId(u.getId());
        dto.setUsername(u.getUsername());
        dto.setFullName(u.getFullName());
        dto.setEmail(u.getEmail());
        dto.setRole(u.getRole());
        dto.setIsActive(u.getIsActive());
        if (u.getLocation() != null) {
            dto.setLocationId(u.getLocation().getId());
            dto.setLocationName(u.getLocation().getName());
        }
        return dto;
    }
}
```

- [ ] **Step 4: Full backend tests + compile check**

```bash
cd backend && mvn test -q
```

Expected: All tests pass, `BUILD SUCCESS`.

- [ ] **Step 5: Commit**

```bash
git add backend/src/main/java/com/pos2w/dto/UserDTO.java \
        backend/src/main/java/com/pos2w/controller/UserController.java \
        backend/src/main/java/com/pos2w/repository/UserRepository.java
git commit -m "feat: add UserController with role-based listing for therapist assignment"
```
