# SDD Progress — Spa Service Extensions Plan
Branch: feature/spa-service-extensions
Base commit: 0b5cf36


Task 1: complete (commits 0b5cf36..7c4dd34, review clean)
  Minor: extra inline comments in SQL — harmless, no fix needed
Task 2: complete (commits 7c4dd34..0230f5e, re-review clean)
  Fixed: @Builder.Default on serviceType/isAddOn, ArgumentCaptor in tests, removed unused import
  Minor (noted for final review): bare @Column on durationMinutes is redundant
Task 3: complete (commit c4c752c, review clean)
  Minor (noted for final review): Select.Option vs options prop inconsistency; single-letter render param `t`
  Bonus fix in commit 3dacbd7: removed flyway-database-postgresql (Flyway 10+ incompatible), pinned Lombok version
