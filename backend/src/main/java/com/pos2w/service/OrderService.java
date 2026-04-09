package com.pos2w.service;

import com.pos2w.dto.OrderDTO;
import com.pos2w.dto.SaleItemDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final UserRepository userRepository;
    private final LocationRepository locationRepository;
    private final PaymentRepository paymentRepository;
    private final SimpMessagingTemplate messagingTemplate;

    @Transactional
    public OrderDTO create(OrderDTO dto, String username) {
        User user = userRepository.findByUsernameAndIsActiveTrue(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));

        Order order = new Order();
        order.setOrderNumber(generateOrderNumber());
        order.setUser(user);
        order.setNotes(dto.getNotes());
        order.setDiscountAmount(dto.getDiscountAmount() != null ? dto.getDiscountAmount() : BigDecimal.ZERO);
        order.setTaxAmount(dto.getTaxAmount() != null ? dto.getTaxAmount() : BigDecimal.ZERO);

        if (dto.getLocationId() != null) {
            locationRepository.findById(dto.getLocationId()).ifPresent(order::setLocation);
        }
        if (dto.getCustomerId() != null) {
            customerRepository.findById(dto.getCustomerId()).ifPresent(order::setCustomer);
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        for (SaleItemDTO itemDto : dto.getItems()) {
            Product product = productRepository.findById(itemDto.getProductId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product", itemDto.getProductId()));

            OrderItem item = new OrderItem();
            item.setOrder(order);
            item.setProduct(product);
            item.setQuantity(itemDto.getQuantity());
            item.setUnitPrice(itemDto.getUnitPrice());
            item.setDiscount(itemDto.getDiscount() != null ? itemDto.getDiscount() : BigDecimal.ZERO);
            BigDecimal lineTotal = itemDto.getUnitPrice()
                    .multiply(BigDecimal.valueOf(itemDto.getQuantity()))
                    .subtract(item.getDiscount());
            item.setLineTotal(lineTotal);
            subtotal = subtotal.add(lineTotal);
            order.getItems().add(item);
        }

        order.setSubtotal(subtotal);
        order.setTotalAmount(subtotal.subtract(order.getDiscountAmount()).add(order.getTaxAmount()));

        Order saved = orderRepository.save(order);

        if (dto.getPaymentMethod() != null) {
            Payment payment = new Payment();
            payment.setOrder(saved);
            payment.setPaymentMethod(dto.getPaymentMethod());
            payment.setAmount(saved.getTotalAmount());
            payment.setStatus("PENDING");
            paymentRepository.save(payment);
        }

        // Broadcast new order via WebSocket
        messagingTemplate.convertAndSend("/topic/orders", toDTO(saved));

        return toDTO(saved);
    }

    @Transactional
    public OrderDTO updateStatus(Long id, String status) {
        Order order = orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order", id));
        order.setStatus(status);
        Order saved = orderRepository.save(order);
        messagingTemplate.convertAndSend("/topic/orders/" + id, toDTO(saved));
        return toDTO(saved);
    }

    public Page<OrderDTO> getByLocation(Long locationId, Pageable pageable) {
        return orderRepository.findByLocationId(locationId, pageable).map(this::toDTO);
    }

    public OrderDTO getById(Long id) {
        return toDTO(orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order", id)));
    }

    private String generateOrderNumber() {
        return "O-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + "-" + (int)(Math.random() * 1000);
    }

    private OrderDTO toDTO(Order o) {
        OrderDTO dto = new OrderDTO();
        dto.setId(o.getId());
        dto.setOrderNumber(o.getOrderNumber());
        dto.setStatus(o.getStatus());
        dto.setSubtotal(o.getSubtotal());
        dto.setDiscountAmount(o.getDiscountAmount());
        dto.setTaxAmount(o.getTaxAmount());
        dto.setTotalAmount(o.getTotalAmount());
        dto.setNotes(o.getNotes());
        dto.setOrderDate(o.getOrderDate());
        if (o.getCustomer() != null) {
            dto.setCustomerId(o.getCustomer().getId());
            dto.setCustomerName(o.getCustomer().getFullName());
        }
        if (o.getLocation() != null) {
            dto.setLocationId(o.getLocation().getId());
            dto.setLocationName(o.getLocation().getName());
        }
        List<SaleItemDTO> items = o.getItems().stream().map(i -> {
            SaleItemDTO idto = new SaleItemDTO();
            idto.setId(i.getId());
            idto.setProductId(i.getProduct().getId());
            idto.setProductName(i.getProduct().getName());
            idto.setQuantity(i.getQuantity());
            idto.setUnitPrice(i.getUnitPrice());
            idto.setDiscount(i.getDiscount());
            idto.setLineTotal(i.getLineTotal());
            return idto;
        }).toList();
        dto.setItems(items);
        return dto;
    }
}
