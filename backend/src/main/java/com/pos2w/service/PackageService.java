package com.pos2w.service;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.dto.ServicePackageDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class PackageService {

    private final ServicePackageRepository servicePackageRepository;
    private final CustomerPackageRepository customerPackageRepository;
    private final CustomerRepository customerRepository;
    private final SaleRepository saleRepository;
    private final LoyaltyTransactionRepository loyaltyTransactionRepository;

    public Page<ServicePackageDTO> listPackages(Pageable pageable) {
        return servicePackageRepository.findByIsActiveTrue(pageable).map(this::toPackageDTO);
    }

    @Transactional
    public ServicePackageDTO createPackage(ServicePackageDTO dto) {
        ServicePackage pkg = new ServicePackage();
        pkg.setName(dto.getName());
        pkg.setDescription(dto.getDescription());
        pkg.setSessionsIncluded(dto.getSessionsIncluded());
        pkg.setBonusSessions(dto.getBonusSessions() != null ? dto.getBonusSessions() : 0);
        pkg.setPrice(dto.getPrice());
        pkg.setValidityDays(dto.getValidityDays());
        return toPackageDTO(servicePackageRepository.save(pkg));
    }

    @Transactional
    public CustomerPackageDTO purchasePackage(Long customerId, Long packageId, Long saleId) {
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", customerId));
        ServicePackage pkg = servicePackageRepository.findById(packageId)
                .orElseThrow(() -> new ResourceNotFoundException("ServicePackage", packageId));

        CustomerPackage cp = new CustomerPackage();
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(pkg.getSessionsIncluded() + pkg.getBonusSessions());
        if (pkg.getValidityDays() != null) {
            cp.setExpiresAt(LocalDateTime.now().plusDays(pkg.getValidityDays()));
        }
        if (saleId != null) {
            saleRepository.findById(saleId).ifPresent(cp::setSale);
        }
        return toCustomerPackageDTO(customerPackageRepository.save(cp));
    }

    @Transactional
    public CustomerPackageDTO redeemSession(Long customerPackageId) {
        CustomerPackage cp = customerPackageRepository.findById(customerPackageId)
                .orElseThrow(() -> new ResourceNotFoundException("CustomerPackage", customerPackageId));
        if (cp.getSessionsRemaining() <= 0 || !"ACTIVE".equals(cp.getStatus())) {
            throw new IllegalStateException("CustomerPackage " + customerPackageId + " has no remaining sessions");
        }
        cp.setSessionsRemaining(cp.getSessionsRemaining() - 1);
        if (cp.getSessionsRemaining() == 0) {
            cp.setStatus("EXHAUSTED");
        }
        return toCustomerPackageDTO(customerPackageRepository.save(cp));
    }

    public List<CustomerPackageDTO> getCustomerPackages(Long customerId) {
        return customerPackageRepository.findByCustomerId(customerId)
                .stream().map(this::toCustomerPackageDTO).toList();
    }

    @Transactional
    public int awardLoyaltyPoints(Long customerId, BigDecimal saleTotal, Long saleId) {
        Customer customer = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", customerId));
        int points = saleTotal.intValue(); // 1 point per $1, floor
        customer.setLoyaltyPoints(customer.getLoyaltyPoints() + points);
        customerRepository.save(customer);

        LoyaltyTransaction tx = new LoyaltyTransaction();
        tx.setCustomer(customer);
        tx.setPointsDelta(points);
        tx.setDescription("Earned from sale");
        if (saleId != null) {
            saleRepository.findById(saleId).ifPresent(tx::setSale);
        }
        loyaltyTransactionRepository.save(tx);
        return points;
    }

    @Transactional
    public void recordRedemption(Customer customer, int pointsRedeemed, Long saleId) {
        LoyaltyTransaction tx = new LoyaltyTransaction();
        tx.setCustomer(customer);
        tx.setPointsDelta(-pointsRedeemed);
        tx.setDescription("Redeemed at checkout");
        if (saleId != null) {
            saleRepository.findById(saleId).ifPresent(tx::setSale);
        }
        loyaltyTransactionRepository.save(tx);
    }

    private ServicePackageDTO toPackageDTO(ServicePackage p) {
        ServicePackageDTO dto = new ServicePackageDTO();
        dto.setId(p.getId());
        dto.setName(p.getName());
        dto.setDescription(p.getDescription());
        dto.setSessionsIncluded(p.getSessionsIncluded());
        dto.setBonusSessions(p.getBonusSessions());
        dto.setPrice(p.getPrice());
        dto.setValidityDays(p.getValidityDays());
        dto.setIsActive(p.getIsActive());
        return dto;
    }

    private CustomerPackageDTO toCustomerPackageDTO(CustomerPackage cp) {
        CustomerPackageDTO dto = new CustomerPackageDTO();
        dto.setId(cp.getId());
        dto.setSessionsRemaining(cp.getSessionsRemaining());
        dto.setPurchasedAt(cp.getPurchasedAt());
        dto.setExpiresAt(cp.getExpiresAt());
        dto.setStatus(cp.getStatus());
        if (cp.getCustomer() != null) {
            dto.setCustomerId(cp.getCustomer().getId());
            dto.setCustomerName(cp.getCustomer().getFullName());
        }
        if (cp.getServicePackage() != null) {
            dto.setPackageId(cp.getServicePackage().getId());
            dto.setPackageName(cp.getServicePackage().getName());
        }
        return dto;
    }
}
