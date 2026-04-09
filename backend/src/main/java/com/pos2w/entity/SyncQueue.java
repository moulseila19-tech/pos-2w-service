package com.pos2w.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;

@Entity
@Table(name = "sync_queue")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class SyncQueue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "location_id")
    private Location location;

    @Column(nullable = false, length = 50)
    private String entityType; // SALE, ORDER, PAYMENT, CUSTOMER, INVENTORY

    private Long entityId;

    @Column(nullable = false, length = 10)
    private String operation; // CREATE, UPDATE, DELETE

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> payload;

    @Column(nullable = false, length = 20)
    private String status = "PENDING"; // PENDING, SYNCED, FAILED

    @Column(nullable = false)
    private Integer attemptCount = 0;

    @Column(columnDefinition = "TEXT")
    private String lastError;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime syncedAt;
}
