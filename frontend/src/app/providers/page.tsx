'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus, Search, Stethoscope } from 'lucide-react'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

type Provider = { id: string; first_name: string; last_name: string; email: string | null; specialty: string; department_id: string | null; phone: string | null; is_active: boolean }

export default function ProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) { setLoading(false); return }
    apiRequest<ApiEnvelope<Provider[]>>('/providers?limit=100')
      .then((response) => setProviders(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load providers.'))
      .finally(() => setLoading(false))
  }, [])

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return providers.filter((item) => !needle || `${item.first_name} ${item.last_name} ${item.email || ''} ${item.specialty}`.toLowerCase().includes(needle))
  }, [providers, search])

  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4"><div><h1 className="text-3xl font-bold text-gray-900">Providers</h1><p className="mt-1 text-gray-600">Manage healthcare providers and their credentials.</p></div><Button asChild size="sm"><Link href="/providers/new"><Plus className="mr-2 h-4 w-4" />New Provider</Link></Button></div>
      <Card className="overflow-hidden"><CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><CardTitle className="text-sm font-semibold">All Providers</CardTitle><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search providers..." className="rounded-lg border border-gray-200 py-2 pl-10 pr-4 text-sm" /></div></CardHeader>
        <CardContent className="p-0">{!signedIn ? <p className="p-6 text-sm text-gray-600">Sign in to view providers. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p> : error ? <p role="alert" className="p-6 text-sm text-red-700">{error}</p> : loading ? <p className="p-6 text-sm text-gray-600">Loading providers…</p> : !rows.length ? <p className="p-6 text-sm text-gray-600">{search ? 'No matching providers.' : 'No providers found.'}</p> :
          <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Provider</TableHead><TableHead>Specialty</TableHead><TableHead>Department ID</TableHead><TableHead>Contact</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{rows.map((item) => <TableRow key={item.id}><TableCell><div className="flex items-center gap-2"><Stethoscope className="h-4 w-4 text-primary-600" /><div><p className="font-medium">{item.first_name} {item.last_name}</p><p className="text-xs text-gray-500">{item.email}</p></div></div></TableCell><TableCell>{item.specialty}</TableCell><TableCell className="font-mono text-xs">{item.department_id || '—'}</TableCell><TableCell>{item.phone || '—'}</TableCell><TableCell><Badge variant={item.is_active ? 'default' : 'secondary'}>{item.is_active ? 'Active' : 'Inactive'}</Badge></TableCell><TableCell><Link href={`/providers/${item.id}`} className="text-primary-700 hover:underline">View</Link></TableCell></TableRow>)}</TableBody></Table></div>}
        </CardContent>
      </Card>
    </div>
  )
}
