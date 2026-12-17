'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiEnvelope, apiRequest } from '@/lib/api'

type Department = { id: string; name: string }

export default function NewProviderPage() {
  const router = useRouter()
  const [departments, setDepartments] = useState<Department[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    apiRequest<ApiEnvelope<Department[]>>('/departments?limit=100')
      .then((response) => setDepartments(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load departments.'))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const phone = String(form.get('phone') || '').trim()
    try {
      await apiRequest('/providers', {
        method: 'POST',
        body: JSON.stringify({
          first_name: form.get('first_name'),
          last_name: form.get('last_name'),
          email: form.get('email'),
          specialty: form.get('specialty'),
          license_number: form.get('license_number'),
          department_id: form.get('department_id'),
          ...(phone ? { phone } : {}),
        }),
      })
      router.push('/providers')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save provider.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <Card>
        <CardHeader><CardTitle>Add Provider</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            {[
              ['First name', 'first_name'],
              ['Last name', 'last_name'],
              ['Email', 'email'],
              ['Specialty', 'specialty'],
              ['License number', 'license_number'],
              ['Phone', 'phone'],
            ].map(([label, name]) => (
              <label key={name} className="text-sm font-medium text-gray-700">
                {label}
                <input name={name} type={name === 'email' ? 'email' : 'text'} required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
            ))}
            <label className="text-sm font-medium text-gray-700 sm:col-span-2">
              Department
              <select name="department_id" required disabled={!departments.length} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2">
                <option value="">Select a department</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </label>
            <div className="flex gap-3 sm:col-span-2">
              <Button type="submit" disabled={busy || !departments.length}>{busy ? 'Saving…' : 'Save Provider'}</Button>
              <Button asChild variant="outline"><Link href="/providers">Cancel</Link></Button>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
