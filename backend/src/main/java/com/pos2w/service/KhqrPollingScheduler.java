package com.pos2w.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.concurrent.*;

@Slf4j
@Component
public class KhqrPollingScheduler {

    private final ScheduledExecutorService executor =
            Executors.newScheduledThreadPool(10);

    private final ConcurrentHashMap<Long, ScheduledFuture<?>> activeTasks =
            new ConcurrentHashMap<>();

    public void schedule(Long paymentId, Runnable pollTask, long intervalMs, long expiryMs) {
        ScheduledFuture<?> future = executor.scheduleAtFixedRate(pollTask, intervalMs, intervalMs, TimeUnit.MILLISECONDS);
        activeTasks.put(paymentId, future);

        executor.schedule(() -> cancel(paymentId), expiryMs, TimeUnit.MILLISECONDS);
        log.info("KHQR polling started for payment {}", paymentId);
    }

    public void cancel(Long paymentId) {
        ScheduledFuture<?> future = activeTasks.remove(paymentId);
        if (future != null && !future.isDone()) {
            future.cancel(false);
            log.info("KHQR polling cancelled for payment {}", paymentId);
        }
    }

    public boolean isActive(Long paymentId) {
        ScheduledFuture<?> future = activeTasks.get(paymentId);
        return future != null && !future.isDone();
    }
}
