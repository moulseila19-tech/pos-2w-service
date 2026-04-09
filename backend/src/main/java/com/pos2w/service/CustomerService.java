package com.pos2w.service;

import com.pos2w.dto.CustomerDTO;
import com.pos2w.entity.Customer;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.CustomerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CustomerService {

    private final CustomerRepository customerRepository;

    public Page<CustomerDTO> getAll(String search, Pageable pageable) {
        if (search != null && !search.isBlank()) {
            return customerRepository.search(search, pageable).map(this::toDTO);
        }
        return customerRepository.findAll(pageable).map(this::toDTO);
    }

    public CustomerDTO getById(Long id) {
        return toDTO(customerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", id)));
    }

    @Transactional
    public CustomerDTO create(CustomerDTO dto) {
        Customer customer = new Customer();
        mapToEntity(dto, customer);
        if (customer.getCustomerCode() == null) {
            customer.setCustomerCode("C" + System.currentTimeMillis());
        }
        return toDTO(customerRepository.save(customer));
    }

    @Transactional
    public CustomerDTO update(Long id, CustomerDTO dto) {
        Customer customer = customerRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Customer", id));
        mapToEntity(dto, customer);
        return toDTO(customerRepository.save(customer));
    }

    private void mapToEntity(CustomerDTO dto, Customer customer) {
        customer.setFullName(dto.getFullName());
        customer.setEmail(dto.getEmail());
        customer.setPhone(dto.getPhone());
        customer.setAddress(dto.getAddress());
    }

    private CustomerDTO toDTO(Customer c) {
        CustomerDTO dto = new CustomerDTO();
        dto.setId(c.getId());
        dto.setCustomerCode(c.getCustomerCode());
        dto.setFullName(c.getFullName());
        dto.setEmail(c.getEmail());
        dto.setPhone(c.getPhone());
        dto.setAddress(c.getAddress());
        dto.setLoyaltyPoints(c.getLoyaltyPoints());
        dto.setStoreCredit(c.getStoreCredit());
        return dto;
    }
}
