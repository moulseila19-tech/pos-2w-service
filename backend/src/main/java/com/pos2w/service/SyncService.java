package com.pos2w.service;

import com.pos2w.dto.SyncBatchRequest;
import com.pos2w.entity.SyncQueue;
import com.pos2w.repository.LocationRepository;
import com.pos2w.repository.SyncQueueRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class SyncService {

    private final SyncQueueRepository syncQueueRepository;
    private final LocationRepository locationRepository;

    @Transactional
    public Map<String, Object> processBatch(SyncBatchRequest request) {
        int success = 0;
        int failed = 0;

        for (SyncBatchRequest.SyncItem item : request.getItems()) {
            try {
                // Mark queue item as synced if it was queued locally
                if (item.getQueueId() != null) {
                    syncQueueRepository.findById(item.getQueueId()).ifPresent(q -> {
                        q.setStatus("SYNCED");
                        q.setSyncedAt(LocalDateTime.now());
                        syncQueueRepository.save(q);
                    });
                }
                success++;
            } catch (Exception e) {
                log.error("Failed to process sync item: {}", item, e);
                failed++;
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("processed", request.getItems().size());
        result.put("success", success);
        result.put("failed", failed);
        return result;
    }

    public Map<String, Object> getStatus(Long locationId) {
        long pending = syncQueueRepository.countByStatus("PENDING");
        long failed = syncQueueRepository.countByStatus("FAILED");
        Map<String, Object> status = new HashMap<>();
        status.put("pendingCount", pending);
        status.put("failedCount", failed);
        return status;
    }
}
