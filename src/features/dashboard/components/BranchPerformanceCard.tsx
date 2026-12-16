import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatBDT } from '@/lib/format'
import { DashboardSectionCard } from './DashboardSectionCard'

interface BranchPerformanceCardProps {
  branches: {
    id: string
    name: string
    sales: number
    collection: number
    profit: number
  }[]
}

export function BranchPerformanceCard({ branches }: BranchPerformanceCardProps) {
  const maxSales = Math.max(...branches.map((b) => b.sales), 1)

  return (
    <DashboardSectionCard title="Branch Performance" action={{ label: 'View all', to: '/settings' }}>
      <div className="overflow-x-auto">
        <Table className="min-w-[280px]">
          <TableHeader>
            <TableRow className="text-[10px] uppercase tracking-wide text-[#6B7280]">
              <TableHead>Branch</TableHead>
              <TableHead>Sales</TableHead>
              <TableHead>Collection</TableHead>
              <TableHead>Profit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {branches.map((b) => (
              <TableRow key={b.id}>
                <TableCell>
                  <p className="font-medium text-[#111111]">{b.name}</p>
                  <div className="mt-1 h-1.5 w-full max-w-[120px] overflow-hidden rounded-full bg-[#F1F5F9]">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.round((b.sales / maxSales) * 100)}%` }}
                    />
                  </div>
                </TableCell>
                <TableCell className="text-xs font-medium">{formatBDT(b.sales)}</TableCell>
                <TableCell className="text-xs">{formatBDT(b.collection)}</TableCell>
                <TableCell className="text-xs font-semibold text-emerald-600">{formatBDT(b.profit)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </DashboardSectionCard>
  )
}
