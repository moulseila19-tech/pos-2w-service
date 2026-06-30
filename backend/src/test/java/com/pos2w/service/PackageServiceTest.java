package com.pos2w.service;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.entity.*;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PackageServiceTest {

    @Mock CustomerPackageRepository customerPackageRepository;
    @Mock ServicePackageRepository servicePackageRepository;
    @Mock CustomerRepository customerRepository;
    @Mock SaleRepository saleRepository;
    @Mock LoyaltyTransactionRepository loyaltyTransactionRepository;

    @InjectMocks PackageService service;

    private Customer makeCustomer(Long id, int loyaltyPoints) {
        Customer c = new Customer();
        c.setId(id);
        c.setFullName("Sophea Keo");
        c.setLoyaltyPoints(loyaltyPoints);
        return c;
    }

    private ServicePackage makePackage(Long id, int sessions, int bonus) {
        ServicePackage sp = new ServicePackage();
        sp.setId(id);
        sp.setName("10-Session Bundle");
        sp.setSessionsIncluded(sessions);
        sp.setBonusSessions(bonus);
        sp.setPrice(new BigDecimal("250.00"));
        sp.setValidityDays(365);
        return sp;
    }

    @Test
    void purchasePackage_validPackage_createsCustomerPackageWithBonusSessions() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 1);

        CustomerPackage saved = new CustomerPackage();
        saved.setId(99L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(11);
        saved.setStatus("ACTIVE");
        saved.setPurchasedAt(LocalDateTime.now());

        when(customerRepository.findById(1L)).thenReturn(Optional.of(customer));
        when(servicePackageRepository.findById(10L)).thenReturn(Optional.of(pkg));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.purchasePackage(1L, 10L, null);

        assertThat(result.getSessionsRemaining()).isEqualTo(11);
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void redeemSession_hasRemainingSessions_decrementsCount() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 0);

        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(3);
        cp.setStatus("ACTIVE");

        CustomerPackage saved = new CustomerPackage();
        saved.setId(5L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(2);
        saved.setStatus("ACTIVE");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.redeemSession(5L);

        assertThat(result.getSessionsRemaining()).isEqualTo(2);
        assertThat(result.getStatus()).isEqualTo("ACTIVE");
    }

    @Test
    void redeemSession_lastSession_marksExhausted() {
        Customer customer = makeCustomer(1L, 0);
        ServicePackage pkg = makePackage(10L, 10, 0);

        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setCustomer(customer);
        cp.setServicePackage(pkg);
        cp.setSessionsRemaining(1);
        cp.setStatus("ACTIVE");

        CustomerPackage saved = new CustomerPackage();
        saved.setId(5L);
        saved.setCustomer(customer);
        saved.setServicePackage(pkg);
        saved.setSessionsRemaining(0);
        saved.setStatus("EXHAUSTED");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));
        when(customerPackageRepository.save(any())).thenReturn(saved);

        CustomerPackageDTO result = service.redeemSession(5L);

        assertThat(result.getSessionsRemaining()).isEqualTo(0);
        assertThat(result.getStatus()).isEqualTo("EXHAUSTED");
    }

    @Test
    void redeemSession_exhaustedPackage_throwsIllegalState() {
        CustomerPackage cp = new CustomerPackage();
        cp.setId(5L);
        cp.setSessionsRemaining(0);
        cp.setStatus("EXHAUSTED");

        when(customerPackageRepository.findById(5L)).thenReturn(Optional.of(cp));

        assertThatThrownBy(() -> service.redeemSession(5L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("no remaining sessions");
    }

    @Test
    void awardLoyaltyPoints_calculatesPointsAndUpdatesCustomer() {
        Customer customer = makeCustomer(1L, 50);
        when(customerRepository.findById(1L)).thenReturn(Optional.of(customer));
        when(customerRepository.save(any())).thenReturn(customer);

        int awarded = service.awardLoyaltyPoints(1L, new BigDecimal("35.50"), null);

        assertThat(awarded).isEqualTo(35);
        assertThat(customer.getLoyaltyPoints()).isEqualTo(85);
    }
}
