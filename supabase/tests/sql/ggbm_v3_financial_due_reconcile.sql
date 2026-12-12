-- Read-only: org vs branch current_due sums (dashboard / directory authority).
-- Org: aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa

WITH org AS (
  SELECT 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid AS id
),
party AS (
  SELECT
    'customer'::text AS kind,
    c.branch_id,
    c.current_due
  FROM customers c
  CROSS JOIN org
  WHERE c.organization_id = org.id AND c.deleted_at IS NULL
  UNION ALL
  SELECT
    'supplier',
    s.branch_id,
    s.current_due
  FROM suppliers s
  CROSS JOIN org
  WHERE s.organization_id = org.id AND s.deleted_at IS NULL
)
SELECT
  kind,
  coalesce(b.code, 'UNASSIGNED') AS branch_code,
  count(*) AS parties,
  coalesce(sum(current_due) FILTER (WHERE current_due > 0), 0) AS due_positive,
  coalesce(sum((-current_due)) FILTER (WHERE current_due < 0), 0) AS advance,
  coalesce(sum(current_due), 0) AS due_net
FROM party p
LEFT JOIN branches b ON b.id = p.branch_id
GROUP BY kind, coalesce(b.code, 'UNASSIGNED')
ORDER BY kind, branch_code;
