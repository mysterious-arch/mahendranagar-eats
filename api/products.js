import { neon } from "@neondatabase/serverless";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: "DATABASE_URL is not configured on the server." });
  }
  try {
    const sql = neon(process.env.DATABASE_URL);
    const type = ["food", "grocery"].includes(req.query.type) ? req.query.type : null;
    const rows = await sql`
      SELECT
        p.id,
        p.name,
        p.description,
        p.price::float8 AS price,
        p.image_url,
        p.stock_quantity,
        c.name AS category,
        c.category_type AS type,
        s.id AS shop_id,
        s.name AS shop,
        s.shop_type
      FROM products p
      JOIN shops s ON s.id = p.shop_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.is_available = true
        AND s.is_active = true
        AND (${type}::text IS NULL OR c.category_type = ${type})
      ORDER BY s.name, p.name
    `;
    return res.status(200).json({ products: rows });
  } catch (error) {
    console.error("Catalog API error:", error);
    return res.status(500).json({ error: "Could not load the catalogue." });
  }
}
