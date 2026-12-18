# 🛒 Minimo Market — Mini Market POS & Shop Management

A clean, modern point-of-sale and inventory app for a small mini market.
Zero dependencies — one Node.js file serves the app and stores everything in a local JSON file.

## What's inside

| View | What you do there |
|---|---|
| **Register** | Tap products to build a ticket, take cash (auto change) or card, print receipts |
| **Inventory** | Add / edit / delete products, restock deliveries, watch low-stock alerts |
| **Dashboard** | Today's revenue, 7-day chart, best sellers, recent sales & receipt reprints |
| **Settings** | Shop name, currency, tax rate, low-stock threshold, export / reset data |

## Run it on your computer

1. Install **Node.js 18 or newer** from https://nodejs.org (skip if you already have it).
2. Unzip this folder somewhere permanent (the `data/` folder is created next to `server.js`).
3. Open a terminal in the folder and run:

   ```bash
   node server.js
   ```

4. Open **http://localhost:4173** in your browser. That's it — no internet needed.

To stop the server, press `Ctrl+C` in the terminal. Your products and sales are saved
automatically in `data/store.json` and are still there when you start it again.

> Want a different port? `PORT=8080 node server.js` (Windows PowerShell: `$env:PORT=8080; node server.js`)

## Use it from other devices in your shop (same Wi-Fi)

The server already listens on all network interfaces, so any device on your local
network can use it — e.g. a tablet at the counter:

1. Find the shop computer's local IP (`ipconfig` on Windows, `ifconfig` / `ip addr` on Mac/Linux) — something like `192.168.1.20`.
2. On the tablet/phone browser, open `http://192.168.1.20:4173`.
3. Allow port 4173 through the computer's firewall if prompted.

All devices share the same live data (refresh to see changes made elsewhere).

## Put it on the public internet

**Follow `DEPLOY-GUIDE.txt`** — a learner-friendly walkthrough for Railway (~$5/month)
with a persistent disk and password login.

The app is cloud-ready. Environment variables:

| Variable | What it does | Example |
|---|---|---|
| `SHOP_PASSWORD` | Turns on the login screen (required before going public!). Unset = no password, for local use. | `SHOP_PASSWORD=horse-battery-42` |
| `DATA_DIR` | Where `store.json` lives — point it at the host's persistent disk. | `DATA_DIR=/data` |
| `PORT` | Port to listen on (hosts set this automatically). | `PORT=8080` |

Security details: sessions are random 256-bit tokens in HttpOnly cookies (30 days),
password comparison is timing-safe, and 5 wrong attempts lock that IP out for 10 minutes.
`GET /api/health` is a public health-check endpoint for the host.

> Note: a local copy and a hosted copy are **separate shops** — data does not sync between them.

## Handy shortcuts (Register)

- `/` — jump to search
- `Enter` in search — add the top match (works with barcode scanners that type SKU + Enter)
- `Enter` in the cash field — charge

## Test / reset

- `node smoke-test.mjs` — runs 17 API checks against a running server
- Settings → **Reset to demo data** — restores the sample catalog and a week of demo sales
- Settings → **Export data** — downloads everything as JSON
