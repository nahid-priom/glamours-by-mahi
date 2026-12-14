# Mahi ERP V5.0 — Premium dashboard assets

## Open the preview
Extract the archive and open `index.html` in a modern browser. Alternatively open `preview/standalone.html` as a single self-contained file. No installation or backend required. The preview works offline. It includes sample date filters (Today/7/30/custom), illustrative branch selection, search, mobile drawer, detail dialogs and expense attachment form preview. All values are simulated and no transaction is posted. The sample branch scaling is illustrative only; never use the fixture calculation in production. Courier status breakdown is an illustrative dispatch cohort, not a live status report. Flash sale campaign totals and recent sales are independently scoped. The active catalog count is an organization-level sample. All sample dates are fixed to December 15, 2026.

## Files
- `index.html`: responsive UI reference
- `css/tokens.css` and `design-tokens.json`: design tokens
- `css/dashboard.css`: layout and component styling
- `js/dashboard.js`: demo interactions and fixture data only
- `icons/`: individual original SVGs, sprite, manifest
- `illustrations/`: original SVG product placeholders, parcel and tag artwork
- `reference/selected-dashboard.webp`: user-selected source mockup
- `preview/`: browser screenshots, generated from actual HTML/CSS
- `docs/COMPONENTS.md`: reusable component contracts
- `docs/IMPLEMENTATION_PROMPT.md`: full developer handoff
- `docs/original-requirements.md`: user-provided requirements
- `docs/QA.md`: preview verification and remaining production requirements

## Important differences from reference
The four original financial and catalog balance cards are restored (Customer Due, Supplier Due, Supplier Advance, Total Products). Recent Sales and AI Brief are included below analytics. Original official logo is not separately supplied; a textual G placeholder is used and must be replaced with the existing logo. Product images are original vector placeholders, not real product photos. Amounts and names are demo data; real financial figures must come from verified ERP data. The selected design is adapted for readability, not a pixel-for-pixel reproduction. No ERP repository, schema, existing component tree or live data was provided; this kit does not modify or verify production.
