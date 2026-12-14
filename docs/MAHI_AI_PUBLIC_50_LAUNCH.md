# Mahi AI Studio — Public 50 Launch

Controlled storefront launch: **50 AI-imaged products**, storefront-only visibility, AVIF on the AI publish path.

## What changed

- `products.is_public_visible` (default `true`) — storefront/RLS/RPC only; ERP `is_active` unchanged
- Scripts under `scripts/ai-public-50/`
- UI: `/ai/public-50`
- AVIF derivatives on CLI publish; storefront prefers `metadata.derivatives` when present

## Commands (npm)

```bash
npm run ai:public50:select
npm run ai:public50:verify-gemini
npm run ai:public50:seed-prompts
npm run ai:public50:generate          # dry-run
npm run ai:public50:generate -- --live
npm run ai:public50:publish           # dry-run
npm run ai:public50:publish -- --live --approve-ready
npm run ai:public50:visibility        # dry-run
npm run ai:public50:visibility -- --apply
npm run ai:public50:verify
npm run ai:public50:rollback-visibility -- --apply
npm run ai:public50:rollback-images -- --apply
```

Reports land in `reports/public-50/` (gitignored).

## Gemini secrets

Edge only:

```text
GEMINI_API_KEY
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com
GEMINI_IMAGE_MODEL=<verified image model>
GEMINI_TEXT_MODEL=gemini-flash-latest
```

Never `VITE_*`. If a key was ever stored in `.env.local` or logged, **rotate it** in Google AI Studio and update Edge secrets — removing the local line is not enough.

## Current blockers (as of implementation)

1. Gemini free-tier image quota exhausted (HTTP 429 / limit 0) — enable billing or wait (~9h per provider message) before `npm run ai:public50:generate -- --live`.
2. Until generation succeeds, do **not** run visibility `--apply` (would hide the catalogue without new AI covers).
3. Confirm Edge secrets with `npx supabase secrets set ... --yes` after operator approval (agent mode cannot consent).

## Safety

- No stock / price / SKU / sales / purchase / accounts mutations
- Original product images are not deleted
- Visibility and image publish are separately roll-backable
- Re-running generate skips successful `public50:` idempotency keys
