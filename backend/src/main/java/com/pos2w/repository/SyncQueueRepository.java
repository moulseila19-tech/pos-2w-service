package com.pos2w.repository;

import com.pos2w.entity.SyncQueue;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SyncQueueRepository extends JpaRepository<SyncQueue, Long> {
    List<SyncQueue> findByStatusOrderByCreatedAtAsc(String status);
    List<SyncQueue> findByLocationIdAndStatusOrderByCreatedAtAsc(Long locationId, String status);
    long countByStatus(String status);
}
