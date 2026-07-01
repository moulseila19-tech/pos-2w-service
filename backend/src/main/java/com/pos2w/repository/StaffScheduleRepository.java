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
