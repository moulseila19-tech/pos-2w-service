package com.pos2w.controller;

import com.pos2w.dto.UserDTO;
import com.pos2w.entity.User;
import com.pos2w.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<Page<UserDTO>> list(
            @RequestParam(required = false) String role,
            Pageable pageable) {
        Page<User> users = (role != null && !role.isBlank())
                ? userRepository.findByRoleAndIsActiveTrue(role, pageable)
                : userRepository.findByIsActiveTrue(pageable);
        return ResponseEntity.ok(users.map(this::toDTO));
    }

    private UserDTO toDTO(User u) {
        UserDTO dto = new UserDTO();
        dto.setId(u.getId());
        dto.setUsername(u.getUsername());
        dto.setFullName(u.getFullName());
        dto.setEmail(u.getEmail());
        dto.setRole(u.getRole());
        dto.setIsActive(u.getIsActive());
        if (u.getLocation() != null) {
            dto.setLocationId(u.getLocation().getId());
            dto.setLocationName(u.getLocation().getName());
        }
        return dto;
    }
}
