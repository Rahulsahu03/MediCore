'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'

type User = { id: string; email: string; role: string; first_name: string; last_name: string }

const linksByRole: Record<string, Array<{ label: string; href: string }>> = {
  patient: [
    { label: 'Dashboard', href: '/' },
    { label: 'My profile', href: '/patients' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'My care', href: '/care' },
  ],
  receptionist: [
    { label: 'Dashboard', href: '/' },
    { label: 'Patients', href: '/patients' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Providers', href: '/providers' },
    { label: 'Departments', href: '/departments' },
  ],
  doctor: [
    { label: 'Dashboard', href: '/' },
    { label: 'Patients', href: '/patients' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Clinical work', href: '/care' },
    { label: 'Providers', href: '/providers' },
  ],
  nurse: [
    { label: 'Dashboard', href: '/' },
    { label: 'Patients', href: '/patients' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Clinical work', href: '/care' },
  ],
  laboratory_technician: [
    { label: 'Dashboard', href: '/' },
    { label: 'Lab work', href: '/care' },
  ],
  billing_officer: [
    { label: 'Dashboard', href: '/' },
    { label: 'Patients', href: '/patients' },
    { label: 'Billing', href: '/billing' },
  ],
  hospital_administrator: [
    { label: 'Dashboard', href: '/' },
    { label: 'Patients', href: '/patients' },
    { label: 'Appointments', href: '/appointments' },
    { label: 'Clinical work', href: '/care' },
    { label: 'Providers', href: '/providers' },
    { label: 'Departments', href: '/departments' },
    { label: 'Billing', href: '/billing' },
  ],
}

export function RoleNavigation({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    setLoadError('')
    if (pathname === '/login' || pathname === '/register' || !getAccessToken()) {
      setUser(null)
      return
    }
    apiRequest<ApiEnvelope<User>>('/auth/me')
      .then((response) => setUser(response.data))
      .catch(() => {
        setUser(null)
        setLoadError('Role navigation could not be loaded. API permissions still apply to all requests.')
      })
  }, [pathname])

  if (pathname === '/' || pathname === '/login' || pathname === '/register') return children

  const links = user ? linksByRole[user.role] || [] : []
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <Link href="/" className="font-bold text-gray-900">MediCore</Link>
            {user && <span className="text-sm text-gray-600">{user.first_name} {user.last_name} · {user.role.replaceAll('_', ' ')}</span>}
          </div>
          {loadError && <p role="status" className="text-xs text-amber-700">{loadError}</p>}
          {links.length > 0 && (
            <nav aria-label="Role-specific navigation" className="flex gap-2 overflow-x-auto pb-1">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={pathname === link.href ? 'page' : undefined}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${pathname === link.href ? 'bg-primary-50 font-medium text-primary-700' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>
      {children}
    </>
  )
}
