# MS Printer API

Backend for MS Printer's management software: orders with custom details per product,
inventory with a stock ledger, payments, expenses and finance reports.
Node + Express + MongoDB (Mongoose). All money is in PKR.

## Run it

This folder is a workspace of the repo's monorepo. Install and run from the repo root:

```
npm install
npm run dev
```

That starts the API and the web app together. The commands below also work from the root
(`npm run dev:memory`, `npm test`, `npm run seed`) or from this folder.

**Without a database (try it out):** `npm run dev:memory` starts a temporary in-memory
MongoDB, fills it with MS Printer's product types, stock and a few demo orders, and runs
the API on http://localhost:4000. Data is lost when it stops.

**With MongoDB Atlas (real data):**

1. Create a free cluster at https://www.mongodb.com/cloud/atlas.
2. Atlas → Database Access: add a database user. Network Access: allow your IP (and later your server's IP).
3. Atlas → Connect → Drivers: copy the connection string.
4. In `server/.env`, set `MONGODB_URI=` to that string, with `/ms-printer` as the database name before the `?`.
5. `npm run seed` adds product types, starting stock and the owner account from
   `SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD` in `.env`. Add `-- --demo` for sample orders.
6. `npm run dev` (restarts on changes) or `npm start`.

`npm test` runs the API tests against an in-memory MongoDB.

## How the shop is modelled

- **Product types** (`/api/product-types`): Wedding Card, Shield, Cup/Trophy, Mug, T-Shirt,
  Wall Clock, Certificate, Calendar, Visiting Card, General Printing. Each has `fields`: the
  custom details an order must capture (a wedding card asks for bride and groom names, event
  dates, venue, language…). Add or edit fields without code.
- **Inventory** (`/api/inventory`): every stock item has a shop `code`, e.g. the wedding card
  design number `WC-1042` from the sample book. Quantity only changes through movements
  (`in` purchase, `out` used/damaged, `adjust` after a count), each recorded with a reason.
- **Orders** (`/api/orders`): numbered `MS-2026-0001`. Each item is a product type plus its
  `specs` and optionally the stock item it uses (`inventoryCode`). Status flow:
  `received → designing → proof_sent → approved → printing → ready → delivered` (or `cancelled`).
  Stock is taken when the order reaches `printing` and returned if it's cancelled after that.
- **Payments**: advance on order creation, then `POST /api/orders/:id/payments`. The order's
  `paid` and `balance` always come from its payments.
- **Expenses** (`/api/expenses`): paper, ink, rent, salaries, electricity, repairs…
- **Reports**: `/api/reports/finance?from=&to=` (sales, collected, expenses, profit,
  outstanding, by product / method / category) and `/api/reports/dashboard` (orders by status,
  due in 3 days, overdue, low stock, collected today).

## Roles

| Role | Can do |
| --- | --- |
| owner | everything, including staff accounts and deleting payments |
| manager | everything except staff accounts |
| staff | customers, orders, payments, stock movements; no expenses or finance report |

## Endpoints

All need `Authorization: Bearer <token>` except `/api/health` and `/api/auth/login`.

| Method | Path | |
| --- | --- | --- |
| POST | /api/auth/login | `{ email, password }` → `{ token, user }` |
| GET | /api/auth/me | current user |
| POST | /api/auth/change-password | `{ currentPassword, newPassword }` |
| GET/POST/PATCH | /api/users, /api/users/:id | staff accounts (owner) |
| GET/POST/PATCH | /api/product-types, /api/product-types/:id or :slug | |
| GET/POST/PATCH/DELETE | /api/customers, /api/customers/:id | `?q=` search; GET :id includes orders and balance |
| GET/POST/PATCH | /api/inventory, /api/inventory/:id or :code | `?category=`, `?q=`, `?lowStock=true` |
| POST | /api/inventory/:id/movements | `{ type, quantity, reason, unitCost? }` |
| GET | /api/inventory/movements/all | stock ledger |
| GET/POST | /api/orders | `?status=`, `?q=`, `?customer=`, `?unpaid=true`, `?from=&to=`, `?sort=due` |
| GET/PATCH | /api/orders/:id or :orderNo | items editable until printing |
| POST | /api/orders/:id/status | `{ status, note? }` |
| POST | /api/orders/:id/payments | `{ amount, kind?, method?, reference?, note? }` |
| GET/DELETE | /api/payments, /api/payments/:id | delete is owner only |
| GET/POST/PATCH/DELETE | /api/expenses | manager and owner |
| GET | /api/reports/finance, /api/reports/dashboard | |

### Creating an order

```json
POST /api/orders
{
  "newCustomer": { "name": "Ahmed Raza", "phone": "0300-1234567" },
  "dueDate": "2026-12-15",
  "items": [{
    "productType": "<wedding-card id>",
    "inventoryCode": "WC-1001",
    "quantity": 400,
    "specs": {
      "brideName": "Ayesha", "groomName": "Ahmed Raza",
      "baratDate": "2026-12-19", "venue": "Royal Palm Marquee, Lahore", "language": "Urdu + English"
    }
  }],
  "advance": { "amount": 20000, "method": "cash" }
}
```
