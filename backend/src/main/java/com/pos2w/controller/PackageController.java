package com.pos2w.controller;

import com.pos2w.dto.CustomerPackageDTO;
import com.pos2w.dto.ServicePackageDTO;
import com.pos2w.service.PackageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/packages")
@RequiredArgsConstructor
public class PackageController {

    private final PackageService packageService;

    @GetMapping
    public ResponseEntity<Page<ServicePackageDTO>> list(Pageable pageable) {
        return ResponseEntity.ok(packageService.listPackages(pageable));
    }

    @PostMapping
    public ResponseEntity<ServicePackageDTO> create(@Valid @RequestBody ServicePackageDTO dto) {
        return ResponseEntity.status(HttpStatus.CREATED).body(packageService.createPackage(dto));
    }

    @PostMapping("/purchase")
    public ResponseEntity<CustomerPackageDTO> purchase(@RequestBody Map<String, Long> body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(packageService.purchasePackage(
                        body.get("customerId"), body.get("packageId"), body.get("saleId")));
    }

    @PostMapping("/redeem/{customerPackageId}")
    public ResponseEntity<CustomerPackageDTO> redeem(@PathVariable Long customerPackageId) {
        return ResponseEntity.ok(packageService.redeemSession(customerPackageId));
    }

    @GetMapping("/customer/{customerId}")
    public ResponseEntity<List<CustomerPackageDTO>> getCustomerPackages(@PathVariable Long customerId) {
        return ResponseEntity.ok(packageService.getCustomerPackages(customerId));
    }
}
