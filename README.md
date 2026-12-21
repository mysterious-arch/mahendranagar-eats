# Mahendranagar Eats — backend sprint

This bundle connects the customer catalogue and checkout to the existing Neon database.

## Included
- `index.html` — customer app that reads products from `/api/products` and submits orders to `/api/orders`.
- `api/products.js` — server-side product catalogue endpoint.
- `api/orders.js` — validates and saves customers, orders, and order items to Neon in one SQL statement.
- `package.json` — Neon serverless driver dependency.

## Deploy
1. In the existing GitHub repository `mysterious-arch/mahendranagar-eats`, replace `index.html`.
2. Add the `api` folder and both JavaScript files, preserving the folder structure.
3. Add/replace `package.json` in the repository root.
4. Commit to the production branch. Vercel should build automatically.
5. Keep `DATABASE_URL` in Vercel Environment Variables only. Never put it in HTML or share it.

## Notes
- The API expects the existing Neon tables: shops, categories, products, customers, orders, order_items.
- Demo shops, categories, and 10 sample products have already been inserted into the existing Neon database.
- The checkout currently supports one shop per order and cash or online-payment intent (online remains pending; no payment is collected).
- Admin/seller authentication and management APIs are not included yet. Do not use this prototype for real customer orders or sensitive data until those protections are added.
