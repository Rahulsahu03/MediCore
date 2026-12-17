'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { apiRequest, saveSession } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type LoginResponse = {
  data: {
    accessToken: string
    refreshToken: string
  }
}

const demoAccounts = [
  { label: 'Patient', role: 'patient', email: 'patient@demo.local' },
  { label: 'Receptionist', role: 'receptionist', email: 'receptionist@demo.local' },
  { label: 'Doctor', role: 'doctor', email: 'doctor@demo.local' },
  { label: 'Nurse', role: 'nurse', email: 'nurse@demo.local' },
  { label: 'Laboratory', role: 'laboratory_technician', email: 'lab@demo.local' },
  { label: 'Billing', role: 'billing_officer', email: 'billing@demo.local' },
  { label: 'Administrator', role: 'hospital_administrator', email: 'admin@demo.local' },
] as const

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    try {
      const result = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
        }),
      })
      saveSession(result.data.accessToken, result.data.refreshToken)
      router.replace('/')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Login failed.')
    } finally {
      setBusy(false)
    }
  }

  async function loginDemo(email: string) {
    setError('')
    setBusy(true)
    try {
      const result = await apiRequest<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: 'DemoPass123!' }),
      })
      saveSession(result.data.accessToken, result.data.refreshToken)
      router.replace('/')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Demo login failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Sign in to MediCore</CardTitle>
          <p className="text-sm text-gray-500">Use your hospital account to continue.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium">
              Email
              <input name="email" type="email" autoComplete="username" required className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="block text-sm font-medium">
              Password
              <input name="password" type="password" autoComplete="current-password" required className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
            <p className="text-center text-sm text-gray-600">
              New patient? <Link href="/register" className="text-primary-700 hover:underline">Create an account</Link>
            </p>
            <Link href="/" className="block text-center text-sm text-primary-700 hover:underline">Back to dashboard</Link>
            {process.env.NEXT_PUBLIC_ENABLE_DEMO_ACCOUNTS !== 'false' && (
              <div className="border-t border-gray-200 pt-4">
                <p className="mb-3 text-sm font-medium text-gray-700">Demo roles</p>
                <div className="grid grid-cols-2 gap-2">
                  {demoAccounts.map((account) => (
                    <button
                      key={account.role}
                      type="button"
                      disabled={busy}
                      onClick={() => loginDemo(account.email)}
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:border-primary-300 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {account.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
