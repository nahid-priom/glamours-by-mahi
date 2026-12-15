export async function captureIntegrityBaseline(pool, organizationId) {
  const client = await pool.connect()
  try {
    const q = async (sql, params = []) => {
      const { rows } = await client.query(sql, params)
      return rows
    }

    const [products] = await q(
      `SELECT
         count(*) FILTER (WHERE deleted_at IS NULL)::int AS products_alive,
         count(*) FILTER (WHERE deleted_at IS NULL AND is_active)::int AS products_active,
         count(*) FILTER (WHERE deleted_at IS NULL AND is_public_visible)::int AS products_public_visible
       FROM products WHERE organization_id = $1`,
      [organizationId],
    )

    const [variants] = await q(
      `SELECT count(*)::int AS variants
       FROM product_variants WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )

    const [images] = await q(
      `SELECT count(*)::int AS product_images
       FROM product_images WHERE organization_id = $1 AND deleted_at IS NULL`,
      [organizationId],
    )

    const [jobs] = await q(
      `SELECT
         count(*)::int AS ai_jobs,
         count(*) FILTER (WHERE status = 'ready')::int AS ready,
         count(*) FILTER (WHERE status = 'published')::int AS published
       FROM ai_generation_jobs WHERE organization_id = $1`,
      [organizationId],
    ).catch(() => [{ ai_jobs: 0, ready: 0, published: 0 }])

    const branchStock = await q(
      `SELECT b.code, b.name,
              coalesce(sum(greatest(ib.quantity, 0)), 0)::numeric AS on_hand
       FROM branches b
       LEFT JOIN stock_locations sl
         ON sl.branch_id = b.id AND sl.deleted_at IS NULL AND sl.is_active
       LEFT JOIN inventory_balances ib
         ON ib.location_id = sl.id AND ib.deleted_at IS NULL
       WHERE b.organization_id = $1 AND b.deleted_at IS NULL
       GROUP BY b.id, b.code, b.name
       ORDER BY b.code`,
      [organizationId],
    )

    const [tx] = await q(
      `SELECT
         (SELECT count(*)::int FROM sales WHERE organization_id = $1 AND deleted_at IS NULL) AS sales,
         (SELECT count(*)::int FROM purchases WHERE organization_id = $1 AND deleted_at IS NULL) AS purchases,
         (SELECT count(*)::int FROM sale_returns WHERE organization_id = $1 AND deleted_at IS NULL) AS returns`,
      [organizationId],
    ).catch(async () => {
      // sale_returns table name may differ; keep soft
      const [sales] = await q(
        `SELECT count(*)::int AS sales FROM sales WHERE organization_id = $1 AND deleted_at IS NULL`,
        [organizationId],
      )
      const [purchases] = await q(
        `SELECT count(*)::int AS purchases FROM purchases WHERE organization_id = $1 AND deleted_at IS NULL`,
        [organizationId],
      )
      return [{ sales: sales.sales, purchases: purchases.purchases, returns: null }]
    })

    const stockTotal = branchStock.reduce((s, r) => s + Number(r.on_hand || 0), 0)

    return {
      capturedAt: new Date().toISOString(),
      organizationId,
      products,
      variants,
      images,
      jobs: jobs || { ai_jobs: 0, ready: 0, published: 0 },
      branchStock,
      stockTotal,
      transactions: tx,
    }
  } finally {
    client.release()
  }
}

export function compareIntegrity(before, after, { allowImageDelta = true } = {}) {
  const issues = []
  if (Number(before.stockTotal) !== Number(after.stockTotal)) {
    issues.push(`stockTotal changed ${before.stockTotal} → ${after.stockTotal}`)
  }
  if (before.transactions?.sales !== after.transactions?.sales) {
    issues.push(`sales count changed ${before.transactions?.sales} → ${after.transactions?.sales}`)
  }
  if (before.transactions?.purchases !== after.transactions?.purchases) {
    issues.push(
      `purchases count changed ${before.transactions?.purchases} → ${after.transactions?.purchases}`,
    )
  }
  if (
    before.transactions?.returns != null &&
    after.transactions?.returns != null &&
    before.transactions.returns !== after.transactions.returns
  ) {
    issues.push(`returns count changed ${before.transactions.returns} → ${after.transactions.returns}`)
  }
  if (before.products.products_alive !== after.products.products_alive) {
    issues.push(
      `products_alive changed ${before.products.products_alive} → ${after.products.products_alive}`,
    )
  }
  if (!allowImageDelta && before.images.product_images !== after.images.product_images) {
    issues.push(`product_images changed unexpectedly`)
  }
  return { ok: issues.length === 0, issues }
}
