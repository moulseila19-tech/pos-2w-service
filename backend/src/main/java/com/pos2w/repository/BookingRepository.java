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
