# Windows 11 setup

## Required free software

- [Node.js LTS](https://nodejs.org/en/download)
- [PostgreSQL](https://www.postgresql.org/download/windows/)
- [Python](https://www.python.org/downloads/windows/)
- [Git](https://git-scm.com/download/win)
- [Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki) — optional
- [LibreOffice](https://www.libreoffice.org/download/download-libreoffice/) — optional, disable conversion if it cannot be isolated

Install PostgreSQL locally, leave it bound to localhost, and create an application-only role:

```powershell
psql -U postgres -c "CREATE USER printflow WITH PASSWORD 'use-a-long-unique-password';"
psql -U postgres -c "CREATE DATABASE printflow OWNER printflow;"
Copy-Item .env.example .env
npm install
npm run prisma:generate -w backend
npm run prisma:migrate -w backend -- --name init
npm run prisma:seed -w backend
```

Run `scripts/setup.ps1` as an Administrator only after reviewing its Task Scheduler command. It creates a startup task; it does not weaken Windows Defender or firewall policies.

## External-service limitations

Cloudflare Tunnel is optional and its availability/terms may change; a permanent custom domain can cost money. Public OpenStreetMap tile servers are not unlimited commercial infrastructure—configure a compliant tile provider or use manual address entry. Browser camera, notifications, geolocation and PWA capabilities can be restricted on insecure local HTTP, especially on mobile. UPI QR verification is manual: payment reference or screenshot never automatically approves an order.

## Hardware baseline

Windows 11, 4-core CPU, 8 GB RAM minimum (16 GB preferred), 100 GB free SSD, reliable local Wi-Fi, and a separate encrypted removable drive for backups. CPU/RAM needs rise materially during OpenCV/PDF conversion.
