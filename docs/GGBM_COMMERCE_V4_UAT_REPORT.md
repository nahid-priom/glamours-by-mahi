# GGBM Commerce V4 — UAT Report

**Status:** IMPLEMENTED — VERIFICATION PENDING

## Automated / evidence

| Check | Result |
|-------|--------|
| Feature branch | `refactor/ggbm-luxury-commerce-v4` |
| Catalogue eligibility counts | ~787 sellable / ~2735 OOS hidden |
| Category covers | 60 mapped; 105 remaining |
| Reports populated | `reports/*.csv` with real rows |
| Typecheck | See CI / local `npm run typecheck` |

## Manual UAT still open

- [ ] Homepage categories show covers
- [ ] Shop lists only in-stock priced products
- [ ] Search/filter URL persistence
- [ ] PDP / bag / checkout on staging
- [ ] Media Center KPIs match reports
- [ ] No production mutating POS/stock tests without approval
