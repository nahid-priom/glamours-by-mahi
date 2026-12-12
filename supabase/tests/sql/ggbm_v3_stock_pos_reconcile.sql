-- Read-only: compare saleable available vs POS-eligible variant counts per branch.
-- Run against linked org aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.

WITH org AS (
  SELECT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid AS id
)
SELECT b.code, b.name,
  count(DISTINCT ib.variant_id) FILTER (
    WHERE greatest(ib.quantity - coalesce(ib.qty_reserved, 0), 0) > 0
  ) AS pos_eligible_variants,
  coalesce(sum(greatest(ib.quantity - coalesce(ib.qty_reserved, 0), 0)), 0) AS saleable_available
FROM branches b
CROSS JOIN org
LEFT JOIN stock_locations sl
  ON sl.branch_id = b.id AND sl.location_type = 'saleable'
 AND sl.is_active AND sl.deleted_at IS NULL
LEFT JOIN inventory_balances ib
  ON ib.location_id = sl.id AND ib.organization_id = org.id AND ib.deleted_at IS NULL
WHERE b.organization_id = org.id AND b.deleted_at IS NULL
GROUP BY b.code, b.name
ORDER BY b.code;
