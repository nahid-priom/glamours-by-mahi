# UI component contract — Mahi ERP V5

The HTML preview is framework-neutral and uses scoped layout classes. Port these styles and assets into existing React/TypeScript components; do not ship the sample script as production logic.

| Component | CSS | Contract |
|---|---|---|
| DashboardHeader | `.topbar`, `.page-head`, `.filters` | Authorized branch, date range, search, notifications, profile. |
| QuickActionGrid | `.quick-grid`, `.action`, `.tone-*` | icon, title, description, permission, existing route. |
| MetricCard | `.metric`, `.metric-copy`, `.metric-icon` | label, formatted value, scope label, state, drill-down. |
| FinancialOverview | `.finance-grid` | 4 equal columns desktop, 2 mobile. |
| OperationOverview | `.operation-grid` | 6 columns wide, 3 intermediate, 2 mobile. |
| CurrentBalances | `.balance-grid` | 4 columns wide, 2 narrow. No date-range summation. |
| Panel | `.panel`, `.panel-head`, `.panel-subtitle`, `.panel-foot` | Header, optional action, contents, footer. |
| ProductTable | `.data-table`, `.product-cell` | stable product/variant ID, real thumbnail, numeric right alignment. |
| VariantPerformance | `.variant-row`, `.variant-bar` | color name, code, quantity, percentage; text in addition to color. |
| SalesTrend | `.chart`, `.legend` | reuse production chart lib; accessible labels, date buckets, currency format. |
| CourierOverview | `.feature-box`, `.mini-grid` | explicit dispatch period, status cohort, COD current balance. |
| FlashSaleOverview | `.flash-box`, `.mini-stat` | campaign scope, active products, orders, revenue. |
| AI launcher | `.floating-ai`, `.ai-note` | authorized navigation, verified data, no API key client-side. |
| Expense form | `dialog`, `.dialog-form`, `.primary` | reuse existing posting form; secure file input and state. |

All SVGs have a 24×24 viewBox, 1.75 stroke and currentColor. For React, import as a component with your existing SVG pipeline, or reuse existing icon library equivalents where preferable. Standalone `<img>` icons do not inherit currentColor from parent; use inline SVG or a mask for color. `icons/sprite.svg` is a reusable symbol file; the static preview embeds identical symbols for offline support. Product illustrations are fallback UI placeholders only. Replace with actual catalog thumbnails. Use the existing official logo; the letter G is just a placeholder.

Spacing: 4/8/12/16/20/24/32 px. Cards 14 px radius; controls 10 px. Desktop sidebar 224 px. Main area fluid. Breakpoints 1600/1400/1250/1099/650/360 px; verify with actual existing app shell. Long amounts wrap rather than truncate; show exact numbers in accessible drill-down. Mobile layout uses two columns and a drawer nav. No external fonts or CDNs are required; use existing licensed font in production.
