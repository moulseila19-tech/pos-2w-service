package com.pos2w.service;

import com.pos2w.dto.PublicOrderItemRequest;
import com.pos2w.dto.PublicOrderRequest;
import com.pos2w.dto.PublicOrderResponse;
import com.pos2w.entity.*;
import com.pos2w.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PublicOrderServiceTest {

    @Mock OrderRepository orderRepository;
    @Mock ProductRepository productRepository;
    @Mock InventoryRepository inventoryRepository;
    @Mock LocationRepository locationRepository;

    @InjectMocks PublicOrderService publicOrderService;

    private Product product;
    private Inventory inventory;
    private Location location;

    @BeforeEach
    void setUp() {
        location = new Location();
        location.setId(1L);
        location.setName("Main Store");

        product = new Product();
        product.setId(10L);
        product.setName("USB-C Hub");
        product.setUnitPrice(new BigDecimal("12.90"));
        product.setIsActive(true);

        inventory = new Inventory();
        inventory.setId(1L);
        inventory.setProduct(product);
        inventory.setLocation(location);
        inventory.setQuantityOnHand(5);
    }

    @Test
    void createOrder_happyPath_returnsOrderIdAndNumber() {
        when(locationRepository.findById(1L)).thenReturn(Optional.of(location));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductIdAndLocationId(10L, 1L))
                .thenReturn(Optional.of(inventory));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order o = inv.getArgument(0);
            o.setId(99L);
            o.setOrderNumber("ONL-ABCD1234");
            return o;
        });

        PublicOrderResponse resp = publicOrderService.createOrder(buildRequest("PICKUP", "KHQR"));

        assertThat(resp.getOrderId()).isEqualTo(99L);
        assertThat(resp.getOrderNumber()).isEqualTo("ONL-ABCD1234");
        assertThat(inventory.getQuantityOnHand()).isEqualTo(4);
        verify(inventoryRepository).save(inventory);
    }

    @Test
    void createOrder_outOfStock_throwsIllegalArgument() {
        inventory.setQuantityOnHand(0);

        when(locationRepository.findById(1L)).thenReturn(Optional.of(location));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(inventoryRepository.findByProductIdAndLocationId(10L, 1L))
                .thenReturn(Optional.of(inventory));

        assertThatThrownBy(() -> publicOrderService.createOrder(buildRequest("PICKUP", "KHQR")))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("out of stock");
    }

    @Test
    void createOrder_deliveryWithoutAddress_throwsIllegalArgument() {
        PublicOrderRequest req = buildRequest("DELIVERY", "PAY_IN_STORE");
        req.setDeliveryAddress(null);

        assertThatThrownBy(() -> publicOrderService.createOrder(req))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Delivery address is required");
    }

    private PublicOrderRequest buildRequest(String fulfillmentType, String paymentMethod) {
        PublicOrderItemRequest item = new PublicOrderItemRequest();
        item.setProductId(10L);
        item.setQuantity(1);

        PublicOrderRequest req = new PublicOrderRequest();
        req.setCustomerName("Seila");
        req.setCustomerPhone("012345678");
        req.setFulfillmentType(fulfillmentType);
        req.setDeliveryAddress("123 Street");
        req.setPaymentMethod(paymentMethod);
        req.setItems(List.of(item));
        return req;
    }
}
