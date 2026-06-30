package com.pos2w.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;

@Service
public class FileStorageService {

    private static final List<String> ALLOWED_TYPES = List.of(
            "image/jpeg", "image/png", "image/gif", "image/webp"
    );
    private static final long MAX_SIZE = 5L * 1024 * 1024; // 5MB

    @Value("${app.upload.dir:uploads}")
    private String uploadDir;

    public String storeProductImage(MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("File is empty");
        }
        if (!ALLOWED_TYPES.contains(file.getContentType())) {
            throw new IllegalArgumentException("Only JPEG, PNG, GIF, and WebP images are allowed");
        }
        if (file.getSize() > MAX_SIZE) {
            throw new IllegalArgumentException("File size must not exceed 5MB");
        }

        Path productDir = Paths.get(uploadDir, "products").toAbsolutePath();
        Files.createDirectories(productDir);

        String original = file.getOriginalFilename();
        String ext = (original != null && original.contains("."))
                ? original.substring(original.lastIndexOf('.'))
                : ".jpg";
        String filename = UUID.randomUUID() + ext;

        Files.copy(file.getInputStream(), productDir.resolve(filename), StandardCopyOption.REPLACE_EXISTING);

        return "/uploads/products/" + filename;
    }

    public void deleteFile(String urlPath) {
        if (urlPath == null || !urlPath.startsWith("/uploads/")) return;
        try {
            Path filePath = Paths.get(uploadDir).toAbsolutePath()
                    .resolve(urlPath.substring("/uploads/".length()));
            Files.deleteIfExists(filePath);
        } catch (IOException ignored) {
        }
    }
}
