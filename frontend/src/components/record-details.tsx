'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Props = {
  resource: string
  title: string
  backHref: string
  fields: string[]
}

function labelFor(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function RecordDetails({ resource, title, backHref, fields }: Props) {
  const [record, setRecord] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) {
      setLoading(false)
      return
    }

    apiRequest<ApiEnvelope<Record<string, unknown>>>(`/${resource}`)
      .then((response) => setRecord(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : `Unable to load ${title.toLowerCase()}.`))
      .finally(() => setLoading(false))
  }, [resource, title])

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
        <Button asChild variant="outline"><Link href={backHref}>Back</Link></Button>
      </div>
      {!signedIn ? <p className="text-sm text-gray-600">Sign in to view this record. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p>
        : error ? <p role="alert" className="text-sm text-red-700">{error}</p>
          : loading ? <p className="text-sm text-gray-600">Loading record…</p>
            : !record ? <p className="text-sm text-gray-600">Record not found.</p>
              : <Card><CardHeader><CardTitle>{String(record.name || `${record.first_name || ''} ${record.last_name || ''}`.trim() || title)}</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
                {fields.map((field) => <div key={field}><p className="text-sm text-gray-500">{labelFor(field)}</p><p className="break-words font-medium">{record[field] == null || record[field] === '' ? '—' : String(record[field])}</p></div>)}
              </CardContent></Card>}
    </main>
  )
}
