package com.pos2w.service;

import com.pos2w.dto.ProductDTO;
import com.pos2w.entity.Product;
import com.pos2w.repository.CategoryRepository;
import com.pos2w.repository.ProductRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import org.mockito.ArgumentCaptor;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    ProductRepository productRepository;

    @Mock
    CategoryRepository categoryRepository;

    @InjectMocks
    ProductService service;

    @Test
    void create_serviceProduct_persistsServiceTypeAndDuration() {
        ProductDTO dto = new ProductDTO();
        dto.setSku("SVC-001");
        dto.setName("Swedish Massage");
        dto.setUnitPrice(new BigDecimal("30.00"));
        dto.setCostPrice(BigDecimal.ZERO);
        dto.setServiceType("SERVICE");
        dto.setDurationMinutes(60);
        dto.setIsAddOn(false);

        Product saved = new Product();
        saved.setId(1L);
        saved.setSku("SVC-001");
        saved.setName("Swedish Massage");
        saved.setUnitPrice(new BigDecimal("30.00"));
        saved.setCostPrice(BigDecimal.ZERO);
        saved.setServiceType("SERVICE");
        saved.setDurationMinutes(60);
        saved.setIsAddOn(false);

        ArgumentCaptor<Product> captor = ArgumentCaptor.forClass(Product.class);
        when(productRepository.save(captor.capture())).thenReturn(saved);

        ProductDTO result = service.create(dto);

        assertThat(captor.getValue().getServiceType()).isEqualTo("SERVICE");
        assertThat(captor.getValue().getDurationMinutes()).isEqualTo(60);
        assertThat(captor.getValue().getIsAddOn()).isFalse();
        assertThat(result.getServiceType()).isEqualTo("SERVICE");
        assertThat(result.getDurationMinutes()).isEqualTo(60);
        assertThat(result.getIsAddOn()).isFalse();
    }

    @Test
    void create_physicalProduct_defaultsToProductType() {
        ProductDTO dto = new ProductDTO();
        dto.setSku("PROD-001");
        dto.setName("Massage Oil");
        dto.setUnitPrice(new BigDecimal("5.00"));
        dto.setCostPrice(new BigDecimal("2.00"));

        Product saved = new Product();
        saved.setId(2L);
        saved.setSku("PROD-001");
        saved.setName("Massage Oil");
        saved.setUnitPrice(new BigDecimal("5.00"));
        saved.setCostPrice(new BigDecimal("2.00"));
        saved.setServiceType("PRODUCT");
        saved.setIsAddOn(false);

        ArgumentCaptor<Product> captor = ArgumentCaptor.forClass(Product.class);
        when(productRepository.save(captor.capture())).thenReturn(saved);

        ProductDTO result = service.create(dto);

        assertThat(captor.getValue().getServiceType()).isEqualTo("PRODUCT");
        assertThat(captor.getValue().getDurationMinutes()).isNull();
        assertThat(result.getServiceType()).isEqualTo("PRODUCT");
        assertThat(result.getDurationMinutes()).isNull();
        assertThat(result.getIsAddOn()).isFalse();
    }
}
