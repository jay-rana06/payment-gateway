# Nova Shop

A full-stack MERN e-commerce starter implementing the supplied project brief: JWT authentication, role-based admin APIs, categories, products, cart, checkout/orders, profile updates, and a responsive React storefront.

## Run locally

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` plus a secure `JWT_SECRET`.
2. Install packages: `npm install` then `npm run install:all`.
3. Populate demo inventory (optional): `npm run seed --prefix server`.
4. Start both apps: `npm run dev`.

The storefront is served by Vite (usually `http://localhost:5173`); the API runs on port 5000. The seed admin credentials are `admin@example.com` / `admin123`—change them outside local development.

## API

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/categories`, admin `POST|PUT|DELETE /api/categories`
- `GET /api/products`, `GET /api/products/:id`, admin `POST|PUT|DELETE /api/products`
- authenticated `GET|POST /api/cart`, `PATCH|DELETE /api/cart/:id`
- authenticated `POST /api/orders`, `GET /api/orders/mine`; admin `GET /api/orders`, `PATCH /api/orders/:id/status`
