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
