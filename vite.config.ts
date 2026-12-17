/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'
import path from 'path'
import { handleHomeFeed } from './api/_lib/home-feed.ts'
import { HOME_FEED_PATH } from './shared/storefront-feed.ts'
import { STOREFRONT_PATH } from './src/lib/deployment/storefront-path.ts'

const PWA_MANIFEST = {
  name: 'Glamorous Gallery By Mahi',
  short_name: 'Glamorous Gallery',
  description: 'Multi-Branch Fashion Retail & E-commerce Business Automation System',
  theme_color: '#F8F6F2',
  background_color: '#F8F6F2',
  lang: 'en',
  dir: 'ltr' as const,
  categories: ['shopping', 'fashion', 'lifestyle'] as const,
}

const analyzeBundle = process.env.ANALYZE === '1'

const appBuildId =
  process.env.VERCEL_GIT_COMMIT_SHA ??
  process.env.VERCEL_DEPLOYMENT_ID ??
  process.env.GITHUB_SHA ??
  `local-${Date.now()}`

function injectBuildIdMeta(): Plugin {
  return {
    name: 'inject-build-id-meta',
    transformIndexHtml(html) {
      const meta = `<meta name="app-build-id" content="${appBuildId}" />`
      if (html.includes('name="app-build-id"')) {
        return html.replace(/<meta name="app-build-id" content="[^"]*" \/>/, meta)
      }
      return html.replace('</head>', `    ${meta}\n  </head>`)
    },
  }
}

/**
 * Storefront first visit: main.tsx dynamically imports the storefront early boot, which
 * starts the public data requests. Without a hint the browser only discovers that chunk
 * after the entry has downloaded, parsed and run — one extra round trip (~250 ms+ on 4G)
 * before any product/category request. These modulepreload links fetch it (and its static
 * imports) in parallel with the entry. Fetch only: nothing executes on ERP/POS pages.
 */
function preloadStorefrontEarlyBoot(): Plugin {
  return {
    name: 'preload-storefront-early-boot',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle
        if (!bundle) return html
        const boot = Object.values(bundle).find(
          (out) =>
            out.type === 'chunk' &&
            out.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/features/storefront/early-boot.ts'),
        )
        if (!boot || boot.type !== 'chunk') return html
        const files = new Set<string>()
        const visit = (fileName: string) => {
          if (files.has(fileName)) return
          files.add(fileName)
          const out = bundle[fileName]
          if (out?.type === 'chunk') out.imports.forEach(visit)
        }
        visit(boot.fileName)
        const links = [...files]
          .filter((file) => !html.includes(`/${file}"`))
          .map((file) => `    <link rel="modulepreload" crossorigin href="/${file}">`)
        // The header lives in the layout chunk; fetched only on storefront paths.
        const layout = Object.values(bundle).find(
          (out) =>
            out.type === 'chunk' &&
            out.facadeModuleId
              ?.replace(/\\/g, '/')
              .endsWith('/src/features/storefront/StorefrontLayout.tsx'),
        )
        const before = new Set(files)
        if (layout) visit(layout.fileName)
        const layoutFiles = [...files].filter(
          (file) => !before.has(file) && !html.includes(`/${file}"`),
        )
        if (layoutFiles.length > 0) {
          links.push(
            `    <script>if(${STOREFRONT_PATH}.test(location.pathname))${JSON.stringify(layoutFiles)}.forEach(function(f){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href='/'+f;document.head.appendChild(l)})</script>`,
          )
        }
        if (links.length === 0) return html
        return html.replace('</head>', () => `${links.join('\n')}\n  </head>`)
      },
    },
  }
}

/** Serves the Vercel function /api/storefront/home-feed in `vite` and `vite preview`. */
function storefrontHomeFeed(): Plugin {
  let env: Record<string, string> = {}
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith(HOME_FEED_PATH)) return next()
    void handleHomeFeed(new Request(`http://localhost${req.url}`, { method: req.method }), {
      supabaseUrl: env.VITE_SUPABASE_URL,
      anonKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    })
      .then(async (response) => {
        res.statusCode = response.status
        response.headers.forEach((value, key) => res.setHeader(key, value))
        // No CDN locally: never let the browser keep product data.
        res.setHeader('cache-control', 'no-store')
        res.end(await response.text())
      })
      .catch(next)
  }
  return {
    name: 'storefront-home-feed',
    config(config, { mode }) {
      env = loadEnv(mode, config.envDir || process.cwd(), 'VITE_')
    },
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

export default defineConfig({
  base: '/',
  define: {
    __APP_BUILD_ID__: JSON.stringify(appBuildId),
  },
  plugins: [
    injectBuildIdMeta(),
    preloadStorefrontEarlyBoot(),
    storefrontHomeFeed(),
    react({
      jsxRuntime: 'automatic',
    }),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: [
        'favicon.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-512-maskable.png',
        'icons/apple-touch-icon.png',
        'icons/icon-monochrome.png',
        'offline.html',
      ],
      manifest: {
        name: PWA_MANIFEST.name,
        short_name: PWA_MANIFEST.short_name,
        description: PWA_MANIFEST.description,
        theme_color: PWA_MANIFEST.theme_color,
        background_color: PWA_MANIFEST.background_color,
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        lang: PWA_MANIFEST.lang,
        dir: PWA_MANIFEST.dir,
        categories: [...PWA_MANIFEST.categories],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-monochrome.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'monochrome',
          },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'offline.html', 'manifest.webmanifest', 'favicon.svg', 'icons/*'],
        globIgnores: ['**/assets/**', '**/*.map'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/print\//, /^\/api\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'product-images',
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            urlPattern: ({ request, sameOrigin, url }) =>
              sameOrigin === true &&
              request.method === 'GET' &&
              request.mode === 'navigate' &&
              !url.pathname.startsWith('/print/') &&
              !url.pathname.startsWith('/assets/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-shell',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
    analyzeBundle
      ? visualizer({
          filename: 'dist/bundle-report.html',
          gzipSize: true,
          brotliSize: true,
          open: false,
          template: 'treemap',
        })
      : undefined,
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@mahi-assets': path.resolve(__dirname, './Assets'),
    },
  },
  assetsInclude: ['**/*.avif'],
  worker: {
    format: 'es',
  },
  server: {
    fs: {
      allow: [path.resolve(__dirname), path.resolve(__dirname, './Assets')],
    },
  },
  build: {
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: 'vendor-router-query',
              test: /node_modules[\\/](react-router|react-router-dom|@tanstack[\\/]react-query)[\\/]/,
            },
            {
              name: 'vendor-supabase',
              test: /node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: 'vendor-recharts',
              test: /node_modules[\\/](recharts|d3-[^/]+|internmap|victory-vendor)[\\/]/,
              // Default (true) also pulls recharts' own dependencies into this chunk —
              // including `clsx`, which the global `cn()` util imports. That made the
              // ~390 KB chart chunk a modulepreload of index.html for every storefront
              // visitor. Shared deps now land in their own chunks; charts still load
              // only on the ERP pages that render them.
              includeDependenciesRecursively: false,
            },
            {
              // Keep AVIF WASM encoder out of the public storefront shell.
              name: 'vendor-image-optimize',
              test: /node_modules[\\/]@jsquash[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    // Unit tests must not require a real .env — client.ts reads these at import time.
    env: {
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    },
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'tests/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['src/test/setup/vitest.setup.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      // Gate on unit-tested logic paths; page/UI trees climb separately toward 80%.
      include: [
        'src/features/pos/cart-utils.ts',
        'src/features/pos/pos-workflows.ts',
        'src/features/sales/schemas/**',
        'src/features/accounting/repositories/unified-core-wrappers.ts',
        'src/lib/permissions/**',
        'src/components/permission-gate/**',
        'src/app/guards/PermissionRoute.tsx',
      ],
      exclude: ['src/**/*.{test,spec}.{ts,tsx}', 'src/**/__tests__/**'],
      thresholds: {
        lines: 50,
        functions: 50,
        branches: 40,
        statements: 50,
      },
    },
  },
})
