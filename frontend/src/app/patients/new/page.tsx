'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { apiRequest } from '@/lib/api'

export default function NewPatientPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const payload = Object.fromEntries(form.entries())
    for (const key of ['phone', 'address']) {
      if (!payload[key]) delete payload[key]
    }

    try {
      await apiRequest('/patients', { method: 'POST', body: JSON.stringify(payload) })
      router.push('/patients')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save patient.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <Card>
        <CardHeader><CardTitle>Register New Patient</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            {[
              ['First name', 'first_name'],
              ['Last name', 'last_name'],
              ['Email', 'email'],
              ['Phone', 'phone'],
              ['Date of birth', 'date_of_birth'],
            ].map(([label, name]) => (
              <label key={name} className="text-sm font-medium text-gray-700">
                {label}
                <input name={name} type={name === 'date_of_birth' ? 'date' : name === 'email' ? 'email' : 'text'} required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
            ))}
            <label className="text-sm font-medium text-gray-700 sm:col-span-2">
              Address
              <textarea name="address" rows={3} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <div className="flex gap-3 sm:col-span-2">
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Patient'}</Button>
              <Button asChild variant="outline"><Link href="/patients">Cancel</Link></Button>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
