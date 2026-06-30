package com.pos2w.repository;

import com.pos2w.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsernameAndIsActiveTrue(String username);
    Optional<User> findByEmailAndIsActiveTrue(String email);
    boolean existsByUsername(String username);
    boolean existsByEmail(String email);
    Page<User> findByRoleAndIsActiveTrue(String role, Pageable pageable);
    Page<User> findByIsActiveTrue(Pageable pageable);
}
