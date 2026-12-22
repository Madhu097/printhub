# PrintFlow

Local-first smart printing and Xerox management for Windows 11. Core operations use the shop computer, PostgreSQL and local filesystem; internet is optional.

## Current implementation

This is an incomplete, unverified prototype. Phase 1 contains source for an API, authentication, shop settings, QR generation and a React admin shell, but the build and database flows have not passed validation. The static preview is a mockup. Do not use this project for real customer documents, payments or orders. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Quick start (Windows PowerShell)

1. Install Node.js LTS, PostgreSQL, Python and Git from the links in [docs/WINDOWS_SETUP.md](docs/WINDOWS_SETUP.md).
2. Copy `.env.example` to `.env`, set a strong database password and `SESSION_SECRET`.
3. Create the database and role, then run:
   ```powershell
   npm install
   npm run prisma:generate -w backend
   npm run prisma:migrate -w backend -- --name init
   npm run prisma:seed -w backend
   npm run dev
   ```
4. Open `http://localhost:5173` and sign in with the seeded credentials from `.env` (change the password immediately).

Production deployment is not yet supported or validated.

For production scripts, security notes, licensing and external-service limitations see `docs/`.
