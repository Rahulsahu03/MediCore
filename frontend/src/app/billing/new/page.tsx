'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ApiEnvelope, apiRequest } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Patient = { id: string; first_name: string; last_name: string }

export default function NewInvoicePage() {
  const router = useRouter()
  const [patients, setPatients] = useState<Patient[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    apiRequest<ApiEnvelope<Patient[]>>('/patients?limit=100')
      .then((response) => setPatients(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load patients.'))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    try {
      await apiRequest('/billing', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: form.get('patient_id'),
          due_date: form.get('due_date') || undefined,
          line_items: [{
            description: form.get('description'),
            amount: Number(form.get('amount')),
            quantity: Number(form.get('quantity')),
          }],
          idempotency_key: crypto.randomUUID(),
        }),
      })
      router.push('/billing')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create invoice.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="mx-auto max-w-3xl p-6"><Card><CardHeader><CardTitle>Create Invoice</CardTitle></CardHeader><CardContent><form onSubmit={submit} className="grid gap-4">
    <label className="text-sm font-medium">Patient<select name="patient_id" required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="">Select patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.first_name} {patient.last_name}</option>)}</select></label>
    <label className="text-sm font-medium">Description<input name="description" required maxLength={200} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label>
    <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Amount<input name="amount" type="number" min="0" step="0.01" required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label><label className="text-sm font-medium">Quantity<input name="quantity" type="number" min="1" defaultValue="1" required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label></div>
    <label className="text-sm font-medium">Due date<input name="due_date" type="date" className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-3"><Button type="submit" disabled={busy || !patients.length}>{busy ? 'Creating…' : 'Create invoice'}</Button><Button asChild variant="outline"><Link href="/billing">Cancel</Link></Button></div>
  </form></CardContent></Card></main>
}
