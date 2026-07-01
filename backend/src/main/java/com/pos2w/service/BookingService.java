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
import java.util.Set;
import java.util.UUID;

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

    private static final Set<String> VALID_STATUSES = Set.of(
            "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW");

    @Transactional
    public BookingDTO updateStatus(Long id, String status) {
        if (!VALID_STATUSES.contains(status)) {
            throw new IllegalArgumentException("Invalid status: " + status);
        }
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking", id));
        booking.setStatus(status);
        return toDTO(bookingRepository.save(booking));
    }

    @Transactional(readOnly = true)
    public Page<BookingDTO> getByLocation(Long locationId, LocalDate date, Pageable pageable) {
        LocalDateTime start = date.atStartOfDay();
        LocalDateTime end = date.atTime(java.time.LocalTime.MAX);
        return bookingRepository.findByLocationIdAndStartTimeBetween(locationId, start, end, pageable)
                .map(this::toDTO);
    }

    @Transactional(readOnly = true)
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
                + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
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
