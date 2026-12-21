import { neon } from "@neondatabase/serverless";

const clean = (value, max = 500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: "DATABASE_URL is not configured on the server." });
  }

  try {
    const body = req.body || {};
    const name = clean(body.name, 120);
    const phone = clean(body.phone, 30);
    const fulfilment = body.fulfilment === "pickup" ? "pickup" : "delivery";
    const address = clean(body.address, 500);
    const landmark = clean(body.landmark, 250);
    const instructions = clean(body.instructions, 500);
    const payment = body.payment === "online" ? "online" : "cash";
    const items = Array.isArray(body.items) ? body.items : [];

    if (!name || !phone) return res.status(400).json({ error: "Name and phone are required." });
    if (!/^[0-9+\-\s]{7,20}$/.test(phone)) return res.status(400).json({ error: "Please enter a valid phone number." });
    if (!items.length || items.length > 30) return res.status(400).json({ error: "Your cart is empty or too large." });
    if (fulfilment === "delivery" && !address && !(Number.isFinite(body.latitude) && Number.isFinite(body.longitude))) {
      return res.status(400).json({ error: "Add a delivery address or choose a map location." });
    }

    const quantities = new Map();
    for (const item of items) {
      const id = String(item.product_id || "");
      const qty = Number(item.quantity);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(qty) || qty < 1 || qty > 50) {
        return res.status(400).json({ error: "One or more cart items are invalid." });
      }
      quantities.set(id, (quantities.get(id) || 0) + qty);
    }

    const sql = neon(process.env.DATABASE_URL);
    const ids = [...quantities.keys()];
    const products = await sql`
      SELECT id, shop_id, name, price::float8 AS price, stock_quantity
      FROM products
      WHERE id = ANY(${ids}::uuid[]) AND is_available = true
    `;
    if (products.length !== ids.length) {
      return res.status(400).json({ error: "A product is no longer available. Refresh the catalogue." });
    }
    const shopIds = [...new Set(products.map(p => p.shop_id))];
    if (shopIds.length !== 1) {
      return res.status(400).json({ error: "Please place separate orders for items from different shops." });
    }

    const lineItems = products.map(p => ({
      product_id: p.id,
      product_name: p.name,
      quantity: quantities.get(p.id),
      unit_price: p.price
    }));
    for (const p of products) {
      const qty = quantities.get(p.id);
      if (p.stock_quantity !== null && p.stock_quantity < qty) {
        return res.status(400).json({ error: `${p.name} does not have enough stock.` });
      }
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    const orderNumber = `ME${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
    const latitude = Number.isFinite(body.latitude) ? body.latitude : null;
    const longitude = Number.isFinite(body.longitude) ? body.longitude : null;
    if ((latitude !== null && (latitude < -90 || latitude > 90)) ||
        (longitude !== null && (longitude < -180 || longitude > 180))) {
      return res.status(400).json({ error: "The map coordinates are invalid." });
    }

    // A single SQL statement keeps the customer, order and order items atomic.
    const result = await sql`
      WITH customer_row AS (
        INSERT INTO customers (name, phone)
        VALUES (${name}, ${phone})
        ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      ),
      order_row AS (
        INSERT INTO orders (
          order_number, customer_id, shop_id, fulfilment_type, order_status,
          payment_method, payment_status, subtotal, delivery_fee, total_amount,
          delivery_address, landmark, instructions, latitude, longitude
        )
        SELECT
          ${orderNumber}, customer_row.id, ${shopIds[0]}::uuid, ${fulfilment}, 'pending',
          ${payment}, 'pending', ${subtotal}, 0, ${subtotal},
          ${fulfilment === "delivery" ? address || null : null},
          ${landmark || null}, ${instructions || null}, ${latitude}, ${longitude}
        FROM customer_row
        RETURNING id, order_number
      ),
      item_rows AS (
        INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, line_total)
        SELECT
          order_row.id,
          item.product_id::uuid,
          item.product_name,
          item.quantity::integer,
          item.unit_price::numeric,
          (item.quantity::numeric * item.unit_price::numeric)
        FROM order_row
        CROSS JOIN jsonb_to_recordset(${JSON.stringify(lineItems)}::jsonb)
          AS item(product_id text, product_name text, quantity integer, unit_price numeric)
        RETURNING id
      )
      SELECT order_row.order_number, order_row.id
      FROM order_row
    `;
    return res.status(201).json({
      success: true,
      order_number: result[0].order_number,
      message: "Order saved to Mahendranagar Eats."
    });
  } catch (error) {
    console.error("Order API error:", error);
    return res.status(500).json({ error: "Could not save your order. Please try again." });
  }
}
