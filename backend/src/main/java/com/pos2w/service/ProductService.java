package com.pos2w.service;

import com.pos2w.dto.ProductDTO;
import com.pos2w.entity.Category;
import com.pos2w.entity.Product;
import com.pos2w.exception.ResourceNotFoundException;
import com.pos2w.repository.CategoryRepository;
import com.pos2w.repository.ProductRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;

    public Page<ProductDTO> getAll(String search, Pageable pageable) {
        Page<Product> products = (search != null && !search.isBlank())
                ? productRepository.search(search, pageable)
                : productRepository.findByIsActiveTrue(pageable);
        return products.map(this::toDTO);
    }

    public ProductDTO getById(Long id) {
        return toDTO(productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id)));
    }

    public ProductDTO getByBarcode(String barcode) {
        return toDTO(productRepository.findByBarcodeAndIsActiveTrue(barcode)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found with barcode: " + barcode)));
    }

    @Transactional
    public ProductDTO create(ProductDTO dto) {
        Product product = new Product();
        mapToEntity(dto, product);
        return toDTO(productRepository.save(product));
    }

    @Transactional
    public ProductDTO update(Long id, ProductDTO dto) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
        mapToEntity(dto, product);
        return toDTO(productRepository.save(product));
    }

    @Transactional
    public void delete(Long id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
        product.setIsActive(false);
        productRepository.save(product);
    }

    private void mapToEntity(ProductDTO dto, Product product) {
        product.setSku(dto.getSku());
        product.setBarcode(dto.getBarcode());
        product.setName(dto.getName());
        product.setDescription(dto.getDescription());
        product.setUnitPrice(dto.getUnitPrice());
        product.setCostPrice(dto.getCostPrice());
        product.setImageUrl(dto.getImageUrl());
        if (dto.getCategoryId() != null) {
            Category category = categoryRepository.findById(dto.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Category", dto.getCategoryId()));
            product.setCategory(category);
        }
        if (dto.getIsActive() != null) {
            product.setIsActive(dto.getIsActive());
        }
        if (dto.getServiceType() != null) {
            product.setServiceType(dto.getServiceType());
        }
        product.setDurationMinutes(dto.getDurationMinutes());
        if (dto.getIsAddOn() != null) {
            product.setIsAddOn(dto.getIsAddOn());
        }
    }

    private ProductDTO toDTO(Product p) {
        ProductDTO dto = new ProductDTO();
        dto.setId(p.getId());
        dto.setSku(p.getSku());
        dto.setBarcode(p.getBarcode());
        dto.setName(p.getName());
        dto.setDescription(p.getDescription());
        dto.setUnitPrice(p.getUnitPrice());
        dto.setCostPrice(p.getCostPrice());
        dto.setImageUrl(p.getImageUrl());
        dto.setIsActive(p.getIsActive());
        dto.setServiceType(p.getServiceType());
        dto.setDurationMinutes(p.getDurationMinutes());
        dto.setIsAddOn(p.getIsAddOn());
        if (p.getCategory() != null) {
            dto.setCategoryId(p.getCategory().getId());
            dto.setCategoryName(p.getCategory().getName());
        }
        return dto;
    }
}
