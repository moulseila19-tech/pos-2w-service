package com.pos2w.dto;

import lombok.Data;

import java.util.List;
import java.util.Map;

@Data
public class SyncBatchRequest {
    private Long locationId;
    private List<SyncItem> items;

    @Data
    public static class SyncItem {
        private Long queueId;
        private String entityType;
        private Long entityId;
        private String operation;
        private Map<String, Object> payload;
        private String createdAt;
    }
}
