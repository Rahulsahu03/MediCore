'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { apiRequest, saveSession } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type RegistrationResponse = {
  data: {
    accessToken: string
    refreshToken: string
  }
}

export default function RegisterPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await apiRequest<RegistrationResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          role: 'patient',
          first_name: form.get('first_name'),
          last_name: form.get('last_name'),
          email: form.get('email'),
          phone: form.get('phone') || undefined,
          date_of_birth: form.get('date_of_birth'),
          gender: form.get('gender') || undefined,
          password: form.get('password'),
        }),
      })
      saveSession(result.data.accessToken, result.data.refreshToken)
      router.replace('/')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Registration failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-2xl">Create a patient account</CardTitle>
          <p className="text-sm text-gray-500">This creates a patient profile linked to your account.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                First name
                <input name="first_name" autoComplete="given-name" required maxLength={100} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium">
                Last name
                <input name="last_name" autoComplete="family-name" required maxLength={100} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Email
              <input name="email" type="email" autoComplete="email" required maxLength={255} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Date of birth
                <input name="date_of_birth" type="date" required max={new Date().toISOString().slice(0, 10)} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium">
                Phone (optional)
                <input name="phone" type="tel" autoComplete="tel" maxLength={50} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
              </label>
            </div>
            <label className="block text-sm font-medium">
              Gender (optional)
              <select name="gender" defaultValue="" className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2">
                <option value="">Prefer not to say</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Password
              <input name="password" type="password" autoComplete="new-password" minLength={8} required className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button className="w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</Button>
            <p className="text-center text-sm text-gray-600">
              Already registered? <Link href="/login" className="text-primary-700 hover:underline">Sign in</Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
