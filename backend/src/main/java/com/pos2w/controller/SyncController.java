package com.pos2w.controller;

import com.pos2w.dto.SyncBatchRequest;
import com.pos2w.service.SyncService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/sync")
@RequiredArgsConstructor
public class SyncController {

    private final SyncService syncService;

    @PostMapping("/batch")
    public ResponseEntity<Map<String, Object>> processBatch(@RequestBody SyncBatchRequest request) {
        return ResponseEntity.ok(syncService.processBatch(request));
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getStatus(
            @RequestParam(required = false) Long locationId) {
        return ResponseEntity.ok(syncService.getStatus(locationId));
    }
}
