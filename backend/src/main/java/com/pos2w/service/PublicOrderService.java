package com.pos2w.service;

import com.pos2w.dto.PublicOrderItemRequest;
import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.entity.*;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PublicOrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final InventoryRepository inventoryRepository;
    private final LocationRepository locationRepository;

    private static final Long DEFAULT_LOCATION_ID = 1L;

    @Transactional
    public PublicOrderResponse createOrder(PublicOrderRequest req) {
        if ("DELIVERY".equals(req.getFulfillmentType()) &&
                (req.getDeliveryAddress() == null || req.getDeliveryAddress().isBlank())) {
            throw new IllegalArgumentException("Delivery address is required for delivery orders");
        }

        Location location = locationRepository.findById(DEFAULT_LOCATION_ID)
                .orElseThrow(() -> new IllegalStateException("Default location not configured"));

        Order order = new Order();
        order.setCustomerName(req.getCustomerName());
        order.setCustomerPhone(req.getCustomerPhone());
        order.setFulfillmentType(req.getFulfillmentType());
        order.setDeliveryAddress(req.getDeliveryAddress());
        order.setPaymentMethod(req.getPaymentMethod());
        order.setSource("ONLINE");
        order.setStatus("PENDING");
        order.setLocation(location);
        order.setOrderNumber(generateOrderNumber());

        BigDecimal subtotal = BigDecimal.ZERO;

        for (PublicOrderItemRequest itemReq : req.getItems()) {
            Product product = productRepository.findById(itemReq.getProductId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Product not found: " + itemReq.getProductId()));

            Inventory inv = inventoryRepository
                    .findByProductIdAndLocationId(product.getId(), DEFAULT_LOCATION_ID)
                    .orElseThrow(() -> new IllegalArgumentException(
                            product.getName() + " is out of stock"));

            if (inv.getQuantityOnHand() < itemReq.getQuantity()) {
                throw new IllegalArgumentException(
                        product.getName() + " is out of stock (available: "
                                + inv.getQuantityOnHand() + ")");
            }

            inv.setQuantityOnHand(inv.getQuantityOnHand() - itemReq.getQuantity());
            inventoryRepository.save(inv);

            BigDecimal lineTotal = product.getUnitPrice()
                    .multiply(BigDecimal.valueOf(itemReq.getQuantity()));
            subtotal = subtotal.add(lineTotal);

            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setProduct(product);
            item.setQuantity(itemReq.getQuantity());
            item.setUnitPrice(product.getUnitPrice());
            item.setLineTotal(lineTotal);
            order.getItems().add(item);
        }

        order.setSubtotal(subtotal);
        order.setTotalAmount(subtotal);

        Order saved = orderRepository.save(order);
        return new PublicOrderResponse(saved.getId(), saved.getOrderNumber());
    }

    private String generateOrderNumber() {
        return "ONL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }
}
