package com.pos2w.repository;

import com.pos2w.entity.CustomerPackage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomerPackageRepository extends JpaRepository<CustomerPackage, Long> {
    List<CustomerPackage> findByCustomerIdAndStatus(Long customerId, String status);
    List<CustomerPackage> findByCustomerId(Long customerId);
}
