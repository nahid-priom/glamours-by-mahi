import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { listAdminUsers } from '../repositories/administration.repository'

export function AdminUsersListPage() {
  const [search, setSearch] = useState('')
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['admin-users', search],
    queryFn: () => listAdminUsers(search),
  })

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
            <Link to="/administration">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Administration
            </Link>
          </Button>
          <h1 className="text-xl font-bold">Users</h1>
        </div>
        <Button asChild size="sm">
          <Link to="/administration/users/new">Create user</Link>
        </Button>
      </div>

      <Input
        placeholder="Search name, username or email…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load users.</p> : null}

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <Table className="min-w-[640px]">
          <TableHeader>
            <TableRow>
              <TableHead className="text-left">Name</TableHead>
              <TableHead className="text-left">Username</TableHead>
              <TableHead className="text-left">Email</TableHead>
              <TableHead className="text-left">Role</TableHead>
              <TableHead className="text-left">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <Link className="font-medium hover:underline" to={`/administration/users/${u.id}`}>
                    {u.full_name}
                  </Link>
                  {u.employee_code ? (
                    <div className="text-xs text-[#9CA3AF]">{u.employee_code}</div>
                  ) : null}
                </TableCell>
                <TableCell>{u.username ?? '—'}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.role_name ?? '—'}</TableCell>
                <TableCell>{u.is_active ? 'Active' : 'Inactive'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
