'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { apiRequest } from '@/lib/api'

export default function NewDepartmentPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const description = String(form.get('description') || '').trim()
    try {
      await apiRequest('/departments', {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), ...(description ? { description } : {}) }),
      })
      router.push('/departments')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save department.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <Card>
        <CardHeader><CardTitle>Add Department</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4">
            <label className="text-sm font-medium text-gray-700">
              Department name
              <input name="name" required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Description
              <textarea name="description" rows={4} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <div className="flex gap-3">
              <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Department'}</Button>
              <Button asChild variant="outline"><Link href="/departments">Cancel</Link></Button>
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
