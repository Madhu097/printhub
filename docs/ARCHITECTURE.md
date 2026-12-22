# PrintFlow local-first architecture

```text
Customer mobile / Admin browser
        | local Wi-Fi HTTP(S), or optional Cloudflare Tunnel
        v
Express API + React static files (Windows 11 shop computer)
  | session/auth, pricing, orders, Socket.IO
  +--> PostgreSQL (localhost only): application data, sessions, jobs
  +--> D:/PrintFlowData (private): uploads, previews, print-ready, receipts
  +--> FastAPI processor (localhost only): OpenCV/PDF processing
  +--> Python print agent (localhost only): Windows spooler/printers
  +--> pg-boss worker (localhost only): cleanup, processing, notifications
```

Only the customer-facing API is eligible for LAN/tunnel exposure. PostgreSQL, the processor and print agent remain bound to localhost.

## Data model

Phase 1 relations:

```text
User 1---* Session (managed by connect-pg-simple)
User 1---* AuditLog
User 1---* Notification
ShopSetting 1---1 active shop configuration
```

Planned Phase 2+ entities: Customer, Order, OrderItem, Document, PrintJob, Payment, Delivery, PriceRule, Printer, InventoryItem, Expense, BackupRecord and ProcessingJob.

### Implemented schema

| Table | Purpose | Key fields |
|---|---|---|
| `User` | Administrator and staff identities | unique email, Argon2 password hash, role, active flag |
| `ShopSetting` | One shop's operating configuration | URL, private storage path, UPI values, delivery radius, notification preference |
| `AuditLog` | Privileged action trail | actor, action, resource, JSON detail, timestamp |
| `Notification` | Recoverable in-app notices | recipient, type, title/body, read timestamp |
| `session` | PostgreSQL session storage (managed by `connect-pg-simple`) | session id, expiry, serialized session data |

`ShopSetting.id` is a fixed singleton (`1`); it is deliberately not a public tenant model.

## Licensing and cost review

All selected application dependencies are permissively licensed or open source: React/MIT, Vite/MIT, Express/MIT, Prisma/Apache-2.0, PostgreSQL/PostgreSQL License, Socket.IO/MIT, Argon2/MIT, Sharp/Apache-2.0, QRCode/MIT, FastAPI/MIT, OpenCV/Apache-2.0, NumPy/BSD, Pillow/HPND, pypdf/BSD-3-Clause, pypdfium2/BSD-3-Clause, Tesseract/Apache-2.0. Verify versions and bundled native licenses again before distribution. Windows, printer drivers and optional LibreOffice retain their own licenses.
