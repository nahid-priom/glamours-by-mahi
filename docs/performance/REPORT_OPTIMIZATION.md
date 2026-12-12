# Report Optimization

`src/features/reports/repositories/reports.repository.ts` now uses server RPCs:

| Report | RPC |
|--------|-----|
| Sales list | `get_sales_report_page` |
| Sales KPIs | `get_sales_report_summary` |
| Branch / salesperson / channel | `get_sales_group_summary` |
| Product performance | `get_product_performance_report` |
| Customer / supplier due | `get_party_due_report` |
| Inventory totals | `get_inventory_balance_totals` + paginated balances |

Hard caps remain on returns/purchases lists (500) where RPC not yet specialized.

Financial totals remain exact filtered aggregates from SQL — not page-slice sums.
