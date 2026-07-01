package com.pos2w.service;

import com.pos2w.dto.SaleDTO;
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
public class SaleService {

    private final SaleRepository saleRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final UserRepository userRepository;
    private final LocationRepository locationRepository;
    private final InventoryRepository inventoryRepository;
    private final PaymentRepository paymentRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final PackageService packageService;

    @Transactional
    public SaleDTO create(SaleDTO dto, String username) {
        User user = userRepository.findByUsernameAndIsActiveTrue(username)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + username));

        Location location = locationRepository.findById(
                        dto.getLocationId() != null ? dto.getLocationId() : user.getLocation().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Location", dto.getLocationId()));

        Sale sale = new Sale();
        sale.setSaleNumber(generateSaleNumber());
        sale.setUser(user);
        sale.setLocation(location);
        sale.setDiscountAmount(dto.getDiscountAmount() != null ? dto.getDiscountAmount() : BigDecimal.ZERO);
        sale.setTaxAmount(dto.getTaxAmount() != null ? dto.getTaxAmount() : BigDecimal.ZERO);

        if (dto.getCustomerId() != null) {
            customerRepository.findById(dto.getCustomerId()).ifPresent(sale::setCustomer);
        }

        BigDecimal subtotal = BigDecimal.ZERO;
        for (SaleItemDTO itemDto : dto.getItems()) {
            Product product = productRepository.findById(itemDto.getProductId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product", itemDto.getProductId()));

            SaleItem item = new SaleItem();
            item.setSale(sale);
            item.setProduct(product);
            item.setQuantity(itemDto.getQuantity());
            item.setUnitPrice(itemDto.getUnitPrice());
            item.setDiscount(itemDto.getDiscount() != null ? itemDto.getDiscount() : BigDecimal.ZERO);
            BigDecimal lineTotal = itemDto.getUnitPrice()
                    .multiply(BigDecimal.valueOf(itemDto.getQuantity()))
                    .subtract(item.getDiscount());
            item.setLineTotal(lineTotal);
            subtotal = subtotal.add(lineTotal);
            sale.getItems().add(item);

            // Deduct inventory
            inventoryRepository.findByProductIdAndLocationId(product.getId(), location.getId())
                    .ifPresent(inv -> {
                        inv.setQuantityOnHand(inv.getQuantityOnHand() - itemDto.getQuantity());
                        inventoryRepository.save(inv);
                    });
        }

        sale.setSubtotal(subtotal);
        sale.setTotalAmount(subtotal.subtract(sale.getDiscountAmount()).add(sale.getTaxAmount()));
        if (dto.getAmountTendered() != null) {
            sale.setAmountTendered(dto.getAmountTendered());
            sale.setChangeAmount(dto.getAmountTendered().subtract(sale.getTotalAmount()));
        }

        Sale saved = saleRepository.save(sale);

        if (saved.getCustomer() != null) {
            if (dto.getLoyaltyPointsRedeemed() != null && dto.getLoyaltyPointsRedeemed() > 0) {
                Customer redeemCustomer = saved.getCustomer();
                int deduct = Math.min(dto.getLoyaltyPointsRedeemed(), redeemCustomer.getLoyaltyPoints());
                redeemCustomer.setLoyaltyPoints(redeemCustomer.getLoyaltyPoints() - deduct);
                customerRepository.save(redeemCustomer);
                packageService.recordRedemption(redeemCustomer, deduct, saved.getId());
            }
            packageService.awardLoyaltyPoints(
                    saved.getCustomer().getId(), saved.getTotalAmount(), saved.getId());
        }

        // Record payment
        Payment payment = new Payment();
        payment.setSale(saved);
        payment.setPaymentMethod(dto.getPaymentMethod());
        payment.setAmount(saved.getTotalAmount());
        payment.setStatus("COMPLETED");
        paymentRepository.save(payment);

        return toDTO(saved);
    }

    public Page<SaleDTO> getByLocation(Long locationId, Pageable pageable) {
        return saleRepository.findByLocationId(locationId, pageable).map(this::toDTO);
    }

    public SaleDTO getById(Long id) {
        return toDTO(saleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Sale", id)));
    }

    private String generateSaleNumber() {
        return "S-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"))
                + "-" + (int)(Math.random() * 1000);
    }

    private SaleDTO toDTO(Sale s) {
        SaleDTO dto = new SaleDTO();
        dto.setId(s.getId());
        dto.setSaleNumber(s.getSaleNumber());
        dto.setSubtotal(s.getSubtotal());
        dto.setDiscountAmount(s.getDiscountAmount());
        dto.setTaxAmount(s.getTaxAmount());
        dto.setTotalAmount(s.getTotalAmount());
        dto.setAmountTendered(s.getAmountTendered());
        dto.setChangeAmount(s.getChangeAmount());
        dto.setStatus(s.getStatus());
        dto.setSaleDate(s.getSaleDate());
        if (s.getCustomer() != null) {
            dto.setCustomerId(s.getCustomer().getId());
            dto.setCustomerName(s.getCustomer().getFullName());
        }
        if (s.getLocation() != null) {
            dto.setLocationId(s.getLocation().getId());
            dto.setLocationName(s.getLocation().getName());
        }
        if (s.getUser() != null) {
            dto.setCashierName(s.getUser().getFullName());
        }
        List<SaleItemDTO> items = s.getItems().stream().map(i -> {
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
