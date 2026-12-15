# Mahi AI Studio V1 — Deployment & Rollback

## Applied

- Migration `20261215000001_mahi_ai_studio_v1.sql` on linked prod
- Edge Functions: `ai-generate-product-image`, `ai-test-connection`

## Secrets (required for live generation)

```bash
npx supabase secrets set --yes \
  GEMINI_API_KEY=... \
  GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com \
  GEMINI_IMAGE_MODEL=<verified-image-model> \
  GEMINI_TEXT_MODEL=gemini-flash-latest
```

## Rollback

1. Disable via `ai_settings.enabled = false` (no code deploy).
2. Or undeploy Edge Functions from dashboard.
3. Migration is additive; do not drop tables without backup — leave in place and revoke `ai.*` role grants if needed.
