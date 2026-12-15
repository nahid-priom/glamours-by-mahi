# Preview QA report

## Verified in this container
- Chromium rendered the self-contained HTML preview using Playwright `set_content` (local file/HTTP navigation was blocked by the environment). The exact same stylesheet, markup, icons and fixture script were embedded; product placeholder SVGs embedded as data URIs.
- No horizontal document overflow at 1920, 1536, 1440, 1280, 1024, 768, 430, 390, 360 and 320 CSS px.
- Today to Last 7 Days updates demo totals; branch selection changes demo totals; custom date selection applies; mobile navigation opens/closes; keyboard Ctrl+K search and lipstick fixture results work; expense form validates and explicitly reports no posting/upload.
- No JavaScript runtime exceptions in tested flow. Node syntax check passed.
- Desktop full-page, mobile full-page, mobile first screen, expense dialog screenshots included. Desktop/mobile visual review completed. These are browser renders, not generated image mockups.

## Not verified / production work
- Real repository integration, backend data, all actual route links, authentication, permission/RLS, actual inventory protection, ledger reconciliation, flash sale engine, AI integration, attachment storage, real API performance, full accessibility audit and production build are not tested or implemented here.
- Preview uses sample data, synthetic branch scaling, fixed demo date, product illustration placeholders and a letter G logo placeholder. Replace with existing brand assets and real data. The source reference has mock KPIs and omits original current balance cards; this design restores them. Category sales and remaining existing panels must be retained in production; the static reference doesn't implement a separate category-sales panel. All actual functionality must be reused as instructed.
- Direct `file://` and localhost navigation were blocked by the test environment; the standalone preview was rendered from its HTML content instead. No claim that actual ERP deployment has been verified.
