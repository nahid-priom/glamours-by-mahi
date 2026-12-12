# Frontend Bundle Analysis

- Routes remain lazy via `src/app/routes/lazy.tsx`.
- Charts already lazy-loaded on dashboard where applicable.
- Added POS search debounce + batched image URL resolution (fewer network calls, not JS size).
- TanStack Virtual not added globally — apply only after measuring DOM cost on specific tables.
- Run `npx vite-bundle-visualizer` locally when publishing a release build for chunk sizes.
