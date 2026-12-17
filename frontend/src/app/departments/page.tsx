'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FileText, Plus, Search } from 'lucide-react'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

type Department = { id: string; name: string; description: string | null; head_provider_id: string | null }

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) { setLoading(false); return }
    apiRequest<ApiEnvelope<Department[]>>('/departments?limit=100')
      .then((response) => setDepartments(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load departments.'))
      .finally(() => setLoading(false))
  }, [])

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return departments.filter((item) => !needle || `${item.name} ${item.description || ''}`.toLowerCase().includes(needle))
  }, [departments, search])

  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4"><div><h1 className="text-3xl font-bold text-gray-900">Departments</h1><p className="mt-1 text-gray-600">Manage hospital departments and their staff.</p></div><Button asChild size="sm"><Link href="/departments/new"><Plus className="mr-2 h-4 w-4" />New Department</Link></Button></div>
      <Card className="overflow-hidden"><CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><CardTitle className="text-sm font-semibold">All Departments</CardTitle><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search departments..." className="rounded-lg border border-gray-200 py-2 pl-10 pr-4 text-sm" /></div></CardHeader>
        <CardContent className="p-0">{!signedIn ? <p className="p-6 text-sm text-gray-600">Sign in to view departments. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p> : error ? <p role="alert" className="p-6 text-sm text-red-700">{error}</p> : loading ? <p className="p-6 text-sm text-gray-600">Loading departments…</p> : !rows.length ? <p className="p-6 text-sm text-gray-600">{search ? 'No matching departments.' : 'No departments found.'}</p> :
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Department</TableHead><TableHead>Head provider ID</TableHead><TableHead>Description</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{rows.map((item) => <TableRow key={item.id}><TableCell><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary-600" /><span className="font-medium">{item.name}</span></div></TableCell><TableCell className="font-mono text-xs">{item.head_provider_id || '—'}</TableCell><TableCell>{item.description || '—'}</TableCell><TableCell><Link href={`/departments/${item.id}`} className="text-primary-700 hover:underline">View</Link></TableCell></TableRow>)}</TableBody></Table></div>}
        </CardContent>
      </Card>
    </div>
  )
}
