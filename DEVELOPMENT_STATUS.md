# Development Status

## Prototype source — Phase 1 incomplete

- Monorepo structure and environment templates; build is not verified
- Local Express API source with session and authentication scaffolding; security and database behavior are unverified
- Prisma PostgreSQL schema: users, shop settings, audit logs and notifications
- Login/logout/current-user endpoints and administrator-only settings endpoints
- Configurable local/customer URL QR generation using the local `qrcode` package
- React/Vite admin shell, login flow and settings dashboard source
- Windows PowerShell setup/start/stop/restart/backup/health/cleanup scripts and setup documentation

## Pending

- Phase 2 through 7: upload/storage, pricing/orders, processor, payments/delivery, print agent, analytics and optional remote access.

## Validation

The application has not passed a build, database migration, login test, security review, or end-to-end test. Dependency installation and local preview attempts failed. The HTML preview is a non-functional mockup, and its QR graphic is decorative. Do not use it for customer data or actual orders. The Windows scripts are unverified and require review before use. License verification, including native dependencies, remains incomplete.
