'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CreditCard, Download, Plus, Search } from 'lucide-react'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type Invoice = { id: string; patient_id: string; total_amount: string | number; status: string; due_date: string | null; created_at: string }

function money(value: string | number) {
  const amount = Number(value)
  return Number.isFinite(amount) ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(amount) : '—'
}

export default function BillingPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')
  const [processingInvoice, setProcessingInvoice] = useState('')

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) { setLoading(false); return }
    apiRequest<ApiEnvelope<Invoice[]>>('/billing?limit=100')
      .then((response) => setInvoices(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load invoices.'))
      .finally(() => setLoading(false))
  }, [])

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return invoices.filter((invoice) => !needle || `${invoice.id} ${invoice.patient_id} ${invoice.status}`.toLowerCase().includes(needle))
  }, [invoices, search])

  async function transitionInvoice(invoice: Invoice, action: 'issue' | 'pay') {
    setError('')
    setProcessingInvoice(invoice.id)
    try {
      const response = await apiRequest<{ data: Invoice }>(`/billing/${invoice.id}/${action}`, { method: 'POST' })
      setInvoices((current) => current.map((item) => item.id === invoice.id ? response.data : item))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update invoice.')
    } finally {
      setProcessingInvoice('')
    }
  }

  function exportCsv() {
    const data = [['Invoice ID', 'Patient ID', 'Amount', 'Status', 'Due date'], ...rows.map((invoice) => [invoice.id, invoice.patient_id, String(invoice.total_amount), invoice.status, invoice.due_date || ''])]
    const csv = data.map((row) => row.map((field) => `"${field.replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'medicore-invoices.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="text-3xl font-bold text-gray-900">Billing</h1><p className="mt-1 text-gray-600">Invoices retrieved from your hospital account.</p></div><div className="flex gap-3"><Button variant="outline" size="sm" onClick={exportCsv} disabled={!invoices.length}><Download className="mr-2 h-4 w-4" />Export</Button><Button asChild size="sm"><Link href="/billing/new"><Plus className="mr-2 h-4 w-4" />New Invoice</Link></Button></div></div>
      <Card><CardHeader className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center"><CardTitle className="text-sm font-semibold">Invoices</CardTitle><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} type="search" placeholder="Search invoices..." className="rounded-lg border border-gray-200 py-2 pl-10 pr-4 text-sm" /></div></CardHeader>
        <CardContent>{!signedIn ? <p className="text-sm text-gray-600">Sign in to view billing records. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p> : error ? <p role="alert" className="text-sm text-red-700">{error}</p> : loading ? <p className="text-sm text-gray-600">Loading invoices…</p> : !rows.length ? <p className="text-sm text-gray-600">{search ? 'No matching invoices.' : 'No invoices found.'}</p> :
          <div className="divide-y">{rows.map((invoice) => <div key={invoice.id} className="flex items-center justify-between gap-4 py-4"><div className="flex min-w-0 items-center gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-50"><CreditCard className="h-5 w-5 text-primary-600" /></div><div className="min-w-0"><p className="truncate font-medium text-gray-900">{invoice.id}</p><p className="truncate text-sm text-gray-500">Patient {invoice.patient_id}</p><p className="text-xs text-gray-500">Due {invoice.due_date ? invoice.due_date.slice(0, 10) : 'not set'}</p></div></div><div className="shrink-0 text-right"><p className="font-semibold text-gray-900">{money(invoice.total_amount)}</p><Badge variant={invoice.status === 'paid' ? 'default' : invoice.status === 'overdue' ? 'destructive' : 'secondary'}>{invoice.status}</Badge><div className="mt-2 flex justify-end gap-2">{invoice.status === 'draft' && <Button size="sm" variant="outline" disabled={processingInvoice === invoice.id} onClick={() => transitionInvoice(invoice, 'issue')}>Issue</Button>}{['issued', 'overdue'].includes(invoice.status) && <Button size="sm" disabled={processingInvoice === invoice.id} onClick={() => transitionInvoice(invoice, 'pay')}>Record payment</Button>}</div></div></div>)}</div>}
        </CardContent>
      </Card>
    </div>
  )
}
