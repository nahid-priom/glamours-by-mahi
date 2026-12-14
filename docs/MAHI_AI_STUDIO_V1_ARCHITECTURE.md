# Mahi AI Studio V1 — Architecture

```text
ERP Product Wizard / FloatingAILauncher /ai/*
        → AIImageGenerator (client)
        → Edge ai-generate-product-image (JWT + ai.generate)
        → Gemini generateContent (IMAGE)
        → Storage ai-generated-images (private)
        → ai_generation_jobs
        → Human approve (ai.approve) + publish (ai.publish)
        → uploadProductImage → product-images
        → Existing storefront
```

Secrets: `GEMINI_API_KEY`, `GEMINI_API_BASE_URL`, `GEMINI_IMAGE_MODEL`, `GEMINI_TEXT_MODEL` (Edge only).
