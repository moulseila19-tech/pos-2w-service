package com.pos2w.service;

import com.pos2w.entity.Inventory;
import com.pos2w.repository.InventoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class LowStockAlertService {

    private final InventoryRepository inventoryRepository;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional
    @Scheduled(fixedDelayString = "PT30M")
    public void checkLowStock() {
        List<Map<String, Object>> alerts = getLowStockItems();
        if (!alerts.isEmpty()) {
            log.warn("Low stock alert: {} items below reorder point", alerts.size());
            messagingTemplate.convertAndSend("/topic/alerts/low-stock", alerts);
        }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getLowStockItems() {
        return inventoryRepository.findLowStock().stream().map(this::toAlert).toList();
    }

    private Map<String, Object> toAlert(Inventory inv) {
        Map<String, Object> m = new HashMap<>();
        m.put("productId", inv.getProduct().getId());
        m.put("productName", inv.getProduct().getName());
        m.put("locationId", inv.getLocation().getId());
        m.put("locationName", inv.getLocation().getName());
        m.put("quantityOnHand", inv.getQuantityOnHand());
        m.put("reorderPoint", inv.getReorderPoint());
        m.put("reorderQuantity", inv.getReorderQuantity());
        return m;
    }
}
