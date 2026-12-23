# Vinayaka PrintHub (PrintFlow)

Smart printing and Xerox management software with a **Customer Upload Portal**, **Live Order Tracker**, **Walk-in POS**, **Print Queue**, **Automatic Paper Inventory**, **Expenses & Analytics**, and **UPI/Portal QR Codes**.

Supports **both**:
- **Local Shop Server** (works offline on Windows 11)
- **Online Cloud** (`Frontend = Vercel` · `Backend = Render` · `Database = Supabase PostgreSQL`)

---

## How to Run Locally (Windows PowerShell)

### 1. First-Time Setup
```powershell
npm install
npm run prisma:generate -w backend
```
*(No `.env` or PostgreSQL required to start locally — PrintFlow runs out of the box on a persistent local store in `data/`.)*

### 2. Start Development Server (Frontend + Backend)
```powershell
npm run dev
```
Open in your browser:
- **Customer Upload Portal:** `http://localhost:5173/#/order`
- **Order Tracker:** `http://localhost:5173/#/track`
- **Admin Dashboard:** `http://localhost:5173/#/admin`
- **Backend API Health:** `http://localhost:5000/api/health`

### Default Login Credentials
- **Admin:** `admin@printflow.local` / `ChangeThisBeforeProduction!`
- **Staff:** `staff@printflow.local` / `StaffPass123!`

*(Change passwords immediately in production.)*

---

## Local Production Build & Start (Single Origin)

```powershell
.\scripts\deploy-start.ps1
```
Or manually:
```powershell
npm run build
$env:NODE_ENV="production"
npm start
```
Serves everything from `http://localhost:5000` (`/#/order`, `/#/track`, `/#/admin`).

---

## Useful Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run backend (`:5000`) and frontend (`:5173`) together |
| `npm run build` | Build both backend and frontend for production |
| `npm start` | Start the compiled production backend (`backend/dist/src/server.js`) |
| `npm run lint` | Type-check backend and frontend |
| `npm run prisma:generate -w backend` | Regenerate Prisma Client |
| `npx --workspace backend prisma db push` | Push Prisma schema to PostgreSQL / Supabase |

---

## Optional PostgreSQL / Supabase Setup

Copy `.env.example` to `.env` (or `backend/.env`), set `DATABASE_URL`, and push the schema:
```powershell
$env:DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"
npm run prisma:generate -w backend
npx --workspace backend prisma db push
```

## Online Cloud Deployment (Vercel + Render + Supabase)

See [docs/CLOUD_DEPLOYMENT.md](docs/CLOUD_DEPLOYMENT.md) for step-by-step instructions.
