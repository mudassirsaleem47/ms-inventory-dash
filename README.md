# MS Printer

Management software for MS Printer: orders with custom details for every kind of job
(wedding cards, shields, cups, mugs, t-shirts, clocks, certificates, calendars, visiting
cards, general printing), inventory, payments, expenses, reports and pricing calculators.

One repo, one app. It is an npm workspaces monorepo:

- `src/`: the web app (React + Vite + Tailwind)
- `server/`: the API (Node + Express + MongoDB Atlas), a workspace. Data model and endpoints are in [server/README.md](server/README.md).
- `api/index.js`: the Vercel Function that runs the API in production

## Run it on this computer

```
npm install
npm run dev
```

One command starts both, using concurrently: the web app on http://localhost:5173 and the
API on port 4000. Sign in with the owner account from `server/.env`
(`SEED_OWNER_EMAIL` / `SEED_OWNER_PASSWORD`) and change that password in Settings.

| Command | What it does |
| --- | --- |
| `npm run dev` | web app + API on the real database |
| `npm run dev:memory` | web app + API on a temporary database with demo orders (wiped when it stops) |
| `npm run dev:web` / `npm run dev:api` | only one of them |
| `npm test` | API tests |
| `npm run seed` | add product types and the owner account to the database (`-- --demo` also adds sample stock and orders) |
| `npm run build` | production build of the web app |

## Deploy on Vercel

Import the repo as **one** Vercel project, with the repo root as the project root.
`vercel.json` builds the web app with Vite and serves the API from `api/index.js` as a
Vercel Function on the same domain: `/api/*` goes to the API, every other path to the app.

Before the first deploy:

1. Vercel project → Settings → Environment Variables: add `MONGODB_URI`, `MONGODB_DB`,
   `JWT_SECRET`, `JWT_EXPIRES_IN`, `BUSINESS_NAME` and `CURRENCY` with the values from `server/.env`.
   (`SEED_OWNER_*` and `API_PORT` are only for this computer.)
2. MongoDB Atlas → Network Access: allow `0.0.0.0/0`, because Vercel functions have no fixed IP.

## Pages

| Page | What it's for |
| --- | --- |
| Overview | Today's collections, orders at each step, what's due in 3 days, low stock |
| New order | Customer, items with their custom details, advance, due date |
| Orders | Find an order, move it to the next step, take payment, print the slip |
| Calculators | Job quote, wedding card price, sheet layout (how many on a sheet), flex / area price |
| Customers | Contact details, their orders and what they still owe |
| Inventory | Stock by code (wedding card designs, mugs, shirts…), add / remove stock |
| Products | The kinds of work and the questions each order form asks; owners build new ones |
| Payments | Every advance and payment received |
| Expenses | Shop spending (owner and manager) |
| Reports | Sales, collected, expenses, profit, still to collect (owner and manager) |
| Settings | Password, staff accounts (owner), theme and sounds |
