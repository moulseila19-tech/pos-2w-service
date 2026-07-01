package com.pos2w;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class Pos2wApplication {

    public static void main(String[] args) {
        SpringApplication.run(Pos2wApplication.class, args);
    }
}
