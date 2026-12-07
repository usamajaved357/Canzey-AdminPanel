<div align="center">

<img src="client/public/icon-192.png" alt="Canzey" width="96" height="96" />

# Canzey Admin & API

**The backend and admin panel behind Canzey: T‑shirts with a prize draw in every purchase.**

Buy a prize‑linked T‑shirt, earn raffle tickets, win the prize. Donate the shirt instead and earn double.

<p>
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20%2B-5FA04E?logo=nodedotjs&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-4-646CFF?logo=vite&logoColor=white" />
  <img alt="Tailwind CSS" src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="MySQL" src="https://img.shields.io/badge/MySQL%20%2F%20MariaDB-8%20%2F%2010.11-4479A1?logo=mysql&logoColor=white" />
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-Auth%20%2B%20FCM-FFCA28?logo=firebase&logoColor=black" />
</p>

[Overview](#overview) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [API](#api-at-a-glance) · [Deployment](#deployment) · [Conventions](#conventions)

</div>

---

## Overview

This repository holds two apps that work together:

| | What it is | Who uses it |
|---|---|---|
| 🧠 **`server/`** | REST API (Node.js + Express + MySQL) | The Canzey mobile app (Flutter) and the admin panel |
| 🖥️ **`client/`** | Admin panel (React + Vite + Tailwind) | The Canzey team, to run the shop and the draws |

The customer‑facing mobile app lives in its own repository and talks to this API.

## Features

### For customers (through the mobile app)
- 🔐 **Sign in** with email, phone, Google or Apple (Firebase Auth, exchanged for an API session)
- 👕 **Shop** T‑shirts by gender, tag and campaign, with colours and sizes
- 🎟️ **Earn tickets** automatically with every prize‑linked purchase
- 💝 **Donate a T‑shirt** at checkout for **2 tickets instead of 1** (donated shirts aren't shipped)
- 🏆 **Follow the draws**: live progress, sold‑out prizes and past winners
- 🔔 **Notifications**: push messages plus an in‑app inbox (order placed / shipped / delivered, "You won!", draw results)

### For the team (admin panel)
- 📊 **Dashboard**: revenue, orders, customers and recent activity
- 🛍️ **Products & prizes**: create products, link them to a prize campaign with a T‑shirt allocation, set the draw date once sold out
- 🎯 **Draws**: see every participant and pick the winner
- 📦 **Orders**: order and payment status, donated vs. shipped items, ZMC Cargo shipping labels and tracking
- 📣 **Notifications**: broadcast to everyone or message selected customers, with deep links into the app
- 🖼️ **Banners & promos**: home‑screen banners and scheduled content
- 👥 **Customers & admin users**: roles (super admin, admin, manager, staff), activation, password resets
- ⚙️ **Settings**: switch T‑shirt donation on or off, test the shipping integration
- 🔑 **Sign‑in that works with password managers** (Google Password Manager, iCloud Passwords), with session expiry handling

## Architecture

```mermaid
flowchart LR
    app["📱 Canzey mobile app<br/>(Flutter)"]
    admin["🖥️ Admin panel<br/>(React + Vite)"]
    api["🧠 Canzey API<br/>(Express)"]
    db[("🗄️ MySQL / MariaDB")]
    fb["🔥 Firebase<br/>Auth + Cloud Messaging"]
    zmc["🚚 ZMC Cargo<br/>(shipping)"]

    app -- "REST /api (customer JWT)" --> api
    admin -- "REST /api (admin JWT)" --> api
    app -. "sign in" .-> fb
    api -- "verify ID tokens, send pushes" --> fb
    api --> db
    api -- "book shipments, labels, tracking" --> zmc
```

**How a purchase becomes a ticket:** the app sends an order → the API checks stock and the prize allocation in one transaction → it issues one ticket per delivered T‑shirt (two per donated one) → the customer gets an "Order placed" notification. When the allocation sells out, the prize moves to **Ready for draw**. An admin sets the draw date and picks the winner, and the winner and every other participant are notified.

## Tech stack

| Layer | Tools |
|---|---|
| API | Node.js (ES modules), Express 4, mysql2, firebase‑admin, jsonwebtoken, bcryptjs, multer |
| Admin panel | React 18, React Router 6, Vite 4, Tailwind CSS 3, lucide‑react, axios |
| Data | MySQL 8 / MariaDB 10.11. The schema is created and upgraded on start |
| Integrations | Firebase Authentication & Cloud Messaging, ZMC Cargo (Iraq domestic shipping) |
| Hosting | Linux VPS, Apache (static admin panel + `/api` reverse proxy), pm2, GitHub Actions |

## Repository layout

```text
Canzey-AdminPanel/
├── client/                    # Admin panel (React + Vite)
│   ├── public/                # Favicon, app icons, web manifest
│   └── src/
│       ├── pages/             # Dashboard, Orders, Products, Campaigns, Draws, …
│       ├── components/        # Layout, header, sidebar, shared UI
│       ├── config/api.js      # API base URL + endpoint map
│       ├── context/           # Signed-in admin (UserContext)
│       └── utils/             # Time zone, money (IQD), session, saved logins
├── server/                    # REST API (Express)
│   ├── server.js              # Boot: env → database setup → routes
│   ├── config/                # Env loading, Firebase, JWT secret
│   ├── routes/                # One router per area (orders, campaigns, …)
│   ├── controllers/           # Request handling and business rules
│   ├── services/              # Push notifications, ZMC Cargo
│   ├── middleware/            # Auth (admin vs. customer tokens), uploads
│   ├── database/              # Connection pool, schema setup, migrations
│   ├── utils/                 # Donation rules, prize availability, time
│   └── api_docs/              # Per-area API notes
└── .github/workflows/         # Automatic deploy on push to main
```

## Getting started

### Prerequisites
- **Node.js 20+** and npm
- **MySQL 8** or **MariaDB 10.11**, with a user that can create a database
- A **Firebase** project (service account for the API), for customer sign‑in and push notifications

### 1. Install

```bash
git clone <this-repo-url>
cd Canzey-AdminPanel
cd server && npm install
cd ../client && npm install
```

### 2. Configure the API

```bash
cd server
cp .env.example .env
```

Fill in `server/.env`. **Never commit this file**: it's git‑ignored, and so are any other `env` files.

| Variable | What it's for |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | Database connection |
| `PORT` | API port (default `5000`) |
| `JWT_SECRET` | **Required.** Signs admin and customer sessions. The API won't start without it. Use a long random string |
| `ADMIN_EMAIL`, `ADMIN_PASS` | Creates the first super admin on the very first start. Change the password afterwards in **Profile → Change password** |
| `FIREBASE_*` | Firebase service account (project id, client email, private key, …) |
| `ZMC_ENVIRONMENT`, `ZMC_SANDBOX_*`, `ZMC_PROD_*` | ZMC Cargo shipping accounts. Keep `sandbox` for local work |

> 💡 **macOS:** AirPlay Receiver uses port 5000. Set `PORT=5001` locally and point the admin panel at it.

### 3. Run the API

```bash
cd server
npm run dev        # nodemon, restarts on changes
# or: npm start
```

On start, the API creates the database and tables if they're missing, applies safe upgrades and creates the first super admin. On a **brand‑new database**, also run the one‑off scripts in `server/database/` and `server/database/migrations/` that add older columns.

### 4. Run the admin panel

```bash
cd client
echo "VITE_API_URL=http://localhost:5000" > .env   # or 5001 on macOS
npm run dev        # http://localhost:3000
```

Sign in with the `ADMIN_EMAIL` / `ADMIN_PASS` you set.

### Scripts

| Where | Command | What it does |
|---|---|---|
| `server/` | `npm run dev` | API with auto‑reload |
| `server/` | `npm start` | API (production mode) |
| `client/` | `npm run dev` | Admin panel dev server on port 3000 |
| `client/` | `npm run build` | Production build into `client/dist` |
| `client/` | `npm run preview` | Serve the production build locally |

## API at a glance

All routes live under **`/api`**. Errors look like `{ "success": false, "message": "…" }`.

| Area | Base path | Used by |
|---|---|---|
| Health check | `GET /api/health` | Monitoring, deploys |
| Customer auth & profile | `/api/firebase/customer` (sign in/up, profile, avatar, tickets, notifications inbox) | App |
| Products | `/api/admin/products` (public list and detail; changes need an admin) | App, admin |
| Prizes & draws | `/api/campaigns`, `/api/draws`, `/api/v1/public/products/:id/prize` | App |
| Orders | `/api/orders` (customers see only their own) | App, admin |
| Banners, content, settings | `/api/v1/public/banners`, `/api/content`, `/api/settings/public` | App |
| Admin areas | `/api/admin/*` (users, customers, campaigns, prizes, draws, tickets, notifications, shipping, dashboard, settings) | Admin |

**Sessions:** customers sign in with Firebase and exchange the ID token at `POST /api/firebase/customer/signin`. Admins sign in at `POST /api/admin/signin`. Both get a 24‑hour JWT (`Authorization: Bearer …`), and each route accepts only its own kind of token. More notes per area are in [`server/api_docs/`](server/api_docs).

## Conventions

- 🕒 **Dates:** the API stores and returns every date and time in **UTC, ISO‑8601 with `Z`** (e.g. `2026-12-05T14:51:30Z`). Dates admins type (draw date, campaign start/end, promo schedule) mean **Iraq time (UTC+3)**, and the admin panel shows times in Iraq time. Use `server/utils/time.js` and `client/src/utils/time.js` for new date fields.
- 💵 **Money:** prices are **Iraqi dinars (IQD)**. Use `formatIQD()` in the admin panel.
- 🎟️ **Tickets:** 1 per delivered T‑shirt, 2 per donated T‑shirt. Prize allocation counts **T‑shirts sold**, not tickets.
- 🔐 **Tokens:** admin and customer JWTs aren't interchangeable. Guard new routes with `requireAdmin` / `requireAdminUser` or `requireCustomer`.
- 🧾 **API changes:** if you change a route, a request or a response, note it for the mobile app team before you ship.

## Deployment

Every push to **`main`** deploys to production through **GitHub Actions** ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)):

1. **Safety checks.** The deploy stops if files were edited directly on the server, or if the server's history doesn't match `main`.
2. **API.** If `server/` changed: install dependencies, restart with pm2, and wait until `/api/health` answers.
3. **Admin panel.** If `client/` changed: build and publish it.
4. **Live check.** The public `/api/health` must answer before the run turns green.

The workflow can also be started by hand from the **Actions** tab, with options to force an admin rebuild or an API restart. It needs the repository secrets `DEPLOY_HOST`, `DEPLOY_USER` and `DEPLOY_SSH_KEY`, plus the variable `DEPLOY_HOST_FINGERPRINT`.

> ⚠️ Treat a push to `main` as a release: review and test locally first.

## Security

- **Never commit secrets.** That means `.env` files, Firebase keys and passwords. Production configuration lives only on the server.
- **First admin login:** change the super admin password straight after the first login (**Profile → Change password**).
- **Reporting:** report security issues privately to the maintainers, not in a public issue.

## Contributing

1. Create a branch from `main`.
2. Run the API and admin panel locally, and test your change end to end.
3. Keep to the [conventions](#conventions) above, and note any API change for the app team.
4. Open a pull request. Merging to `main` deploys.

## License

MIT

<div align="center">
<sub>Made for Canzey · Admin panel and API</sub>
</div>
