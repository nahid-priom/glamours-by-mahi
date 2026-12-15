# Mahi AI Studio V1 — Gemini API POC

**Status:** BLOCKED — `GEMINI_API_KEY` not present in environment or confirmed Supabase secrets at implementation time (2026-12-15).

## Required Edge secrets (names only)

```text
GEMINI_API_KEY
GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com
GEMINI_IMAGE_MODEL=<verified after ListModels + image test>
GEMINI_TEXT_MODEL=gemini-flash-latest
```

Set with: `npx supabase secrets set --linked GEMINI_API_KEY=... GEMINI_API_BASE_URL=... GEMINI_IMAGE_MODEL=... GEMINI_TEXT_MODEL=gemini-flash-latest`

## Verification steps (when key available)

1. Text probe: `POST .../v1beta/models/gemini-flash-latest:generateContent`
2. `GET .../v1beta/models` — pick image-capable ID (candidates: `gemini-2.5-flash-image`, `gemini-3.1-flash-image`)
3. Image probe: `responseModalities: ["IMAGE"]` + source `inlineData` + fashion/cosmetics sample
4. Persist verified model into `ai_settings.image_model` and `GEMINI_IMAGE_MODEL` secret
5. Confirm Edge `ai-test-connection` returns `configured: true` without echoing the key

## Result

Live image generation **not verified** in this pass. Adapter + Edge function implemented to call the configured model when secrets exist.
