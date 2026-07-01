# SDD Progress — Therapist Booking System Plan
Branch: feature/therapist-booking-system (changes forward-ported into feature/packages-loyalty)
Base commit: 0230f5e

Task 1: complete (commit 8506762, review clean)
Task 2: complete (commit 3e2c502, review clean)
  Booking + StaffSchedule entities + repos
Task 3: complete (commit aa1fcdd, review clean)
  BookingDTO + StaffScheduleDTO
Task 4: complete (commit 067c9e3, review clean)
  BookingService — double-booking prevention, overlap JPQL
Task 5: complete (commit 5d8ef52, review clean)
  BookingController + SecurityConfig
Task 6: complete (commit 28a2005, review clean)
  BookingsPage + NewBookingModal frontend
Task 7: complete (commit caadb0b, review clean)
  UserController — role-based therapist listing + UserDTO

Final review (retry): 2 Important findings fixed in feature/packages-loyalty
  Fixed (13f406a): validate booking status against enum set; UUID suffix for booking number
  Minor (not fixed): UserController exposes all users to any authenticated role
  Minor (not fixed): @Builder on entities traps future callers (no bug today)
