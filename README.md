# ShopLedger

ShopLedger is a legacy Point of Sale (POS) application built with Node.js and Express. It supports product management, customer records, order processing, inventory updates, coupon discounts, GST calculations, and invoice generation.

## Historical invoice pricing

New orders retain a pricing snapshot so later changes to coupon or GST rules do not change their invoices. Invoice calculation uses the saved snapshot when available, saved order totals for older orders, and current rules only as a labeled estimate when historical figures are missing. Legacy orders without item-level GST data identify those details as unavailable.

## Run locally

Requires Node.js and npm. Install dependencies with `npm ci`, then start the app with `npm start`. The app listens on `PORT` when set, or port 3000 otherwise. Run the automated tests with `npm test`.

The default JSON database is `data/db.json`, preserving the existing local development setup. To use a different file, set `SHOPLEDGER_DB_FILE` to its path. If that path does not exist, ShopLedger creates its parent directory and copies the checked-in demo database there on first read.

Set `SHOPLEDGER_ADMIN_KEY` in the environment to enable `GET /api/admin/export?key=...`. When it is unset, the endpoint denies access. Do not commit real secrets; `.env.example` lists the supported settings. The project does not load `.env` files automatically, so set variables in your shell or deployment environment.

## Render demo deployment

The included `render.yaml` defines a free Node web service. Create a Render Blueprint from this repository; it uses `npm ci` to build and `npm start` to launch. Render supplies `PORT`, and the Blueprint generates `SHOPLEDGER_ADMIN_KEY` for the admin export endpoint.

### Demo data persistence and privacy

The default database is the checked-in `data/db.json`. The Render free service uses the instance's ephemeral filesystem: orders, inventory changes, customer updates, and other writes may disappear when the service restarts or redeploys. Data is not backed up, and this demo must not be treated as durable storage. Redeploys can also restore the seed database from the repository.

`SHOPLEDGER_DB_FILE` can point to another writable path. A path on an ephemeral filesystem has the same persistence limitation. Persistent disks are not included in this free demo configuration; managed storage and paid services are intentionally not provisioned. For a disposable demo, use sample data only and expect changes to be reset. Do not enter real customer, payment, or other sensitive information: most application API routes are not authenticated.

The admin export key is generated as a Render environment variable. The existing export endpoint accepts it as a query parameter, so anyone with the complete URL can use it; treat the key and exported data as secrets, and avoid sharing or logging that URL.
