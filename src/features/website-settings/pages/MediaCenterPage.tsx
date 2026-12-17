import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, ImageIcon, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { fetchMediaHealth } from '@/features/storefront/repositories/storefront-catalog.repository'
import { STOREFRONT_ORG_SLUG } from '@/config/catalog'
import { WebsiteTabs } from './WebsiteSettingsPage'
import { downloadCsv } from '@/lib/format'

type Health = {
  total_products?: number
  active_products?: number
  with_images?: number
  missing_images?: number
  sellable_missing_images?: number
  categories_total?: number
  categories_missing_image?: number
  publicly_sellable?: number
  brands_total?: number
  brands_missing_image?: number
}

function Kpi({ label, value, tone }: { label: string; value: number | string; tone?: 'warn' | 'ok' }) {
  return (
    <div className="rounded-xl border border-[var(--sf-border)] bg-white px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-[var(--sf-muted)]">{label}</p>
      <p
        className={
          tone === 'warn'
            ? 'mt-1 text-2xl font-semibold tabular-nums text-[#BE123C]'
            : tone === 'ok'
              ? 'mt-1 text-2xl font-semibold tabular-nums text-[#15803D]'
              : 'mt-1 text-2xl font-semibold tabular-nums text-[var(--sf-ink)]'
        }
      >
        {value}
      </p>
    </div>
  )
}

export function MediaCenterPage() {
  const [search, setSearch] = useState('')
  const query = useQuery({
    queryKey: ['website', 'media-health', STOREFRONT_ORG_SLUG],
    queryFn: () => fetchMediaHealth(STOREFRONT_ORG_SLUG),
  })

  const health = (query.data ?? {}) as Health

  const rows = useMemo(
    () => [
      { metric: 'Total products', value: health.total_products ?? '—' },
      { metric: 'Active products', value: health.active_products ?? '—' },
      { metric: 'Publicly sellable', value: health.publicly_sellable ?? '—' },
      { metric: 'Products with images', value: health.with_images ?? '—' },
      { metric: 'Products missing images', value: health.missing_images ?? '—' },
      {
        metric: 'Sellable missing images (P1)',
        value: health.sellable_missing_images ?? '—',
      },
      { metric: 'Categories total', value: health.categories_total ?? '—' },
      {
        metric: 'Categories missing covers',
        value: health.categories_missing_image ?? '—',
      },
    ],
    [health],
  )

  const filtered = rows.filter((r) =>
    search.trim() ? r.metric.toLowerCase().includes(search.trim().toLowerCase()) : true,
  )

  function exportSummary() {
    downloadCsv(
      'media_health_summary.csv',
      ['metric', 'value'],
      filtered.map((r) => [r.metric, r.value]),
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-[var(--sf-ink)]">Media Center</h1>
          <p className="mt-1 text-sm text-[var(--sf-muted)]">
            Audit product and category imagery against the live ERP catalogue. Reports under{' '}
            <code className="text-xs">reports/</code> contain full row-level exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={exportSummary}>
            <Download className="mr-1.5 h-4 w-4" />
            Export summary
          </Button>
        </div>
      </div>

      <WebsiteTabs />

      {query.isLoading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--sf-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading media health…
        </div>
      ) : null}

      {query.isError ? (
        <p className="rounded-xl border border-[#FECACA] bg-[#FFF1F2] px-4 py-3 text-sm text-[#BE123C]">
          {(query.error as Error)?.message ||
            'Could not load media health. Requires website/products permission and migration 00015.'}
        </p>
      ) : null}

      {!query.isLoading && !query.isError ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Publicly sellable" value={health.publicly_sellable ?? 0} tone="ok" />
            <Kpi label="With images" value={health.with_images ?? 0} />
            <Kpi
              label="Sellable missing images"
              value={health.sellable_missing_images ?? 0}
              tone={(health.sellable_missing_images ?? 0) > 0 ? 'warn' : 'ok'}
            />
            <Kpi
              label="Categories missing covers"
              value={health.categories_missing_image ?? 0}
              tone={(health.categories_missing_image ?? 0) > 0 ? 'warn' : 'ok'}
            />
          </div>

          <div className="rounded-2xl border border-[var(--sf-border)] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--sf-ink)]">
                <ImageIcon className="h-4 w-4 text-[var(--sf-primary)]" />
                Health metrics
              </div>
              <Input
                className="h-9 max-w-xs"
                placeholder="Filter metrics…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="border-[var(--sf-border)] text-left text-[11px] uppercase text-[var(--sf-muted)]">
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.metric} className="border-[var(--sf-divider)]">
                    <TableCell>{row.metric}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{row.value}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <p className="text-xs text-[var(--sf-muted)]">
            AVIF optimization pipeline: <code>node scripts/commerce-v4/optimize-to-avif.mjs</code>.
            Row-level CSVs are generated into <code>reports/</code> (not publicly served).
          </p>
        </>
      ) : null}
    </div>
  )
}
