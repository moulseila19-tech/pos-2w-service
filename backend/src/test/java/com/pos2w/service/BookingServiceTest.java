package com.pos2w.service;

import com.pos2w.dto.BookingDTO;
import com.pos2w.entity.*;
import com.pos2w.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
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

        User creator = new User();
        creator.setId(10L);
        creator.setFullName("Admin");
        creator.setLocation(makeLocation(1L));

        when(userRepository.findByUsernameAndIsActiveTrue("admin")).thenReturn(Optional.of(creator));
        when(locationRepository.findById(1L)).thenReturn(Optional.of(makeLocation(1L)));
        when(productRepository.findById(3L)).thenReturn(Optional.of(makeService(3L, 60)));
        when(userRepository.findById(2L)).thenReturn(Optional.of(makeTherapist(2L)));
        when(bookingRepository.findOverlappingBookings(eq(2L), any(), any(), isNull()))
                .thenReturn(List.of());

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

        User creator = new User();
        creator.setId(10L);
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
        dto.setTherapistId(null);
        dto.setProductId(3L);
        dto.setStartTime(start);

        User creator = new User();
        creator.setId(10L);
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
