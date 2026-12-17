'use client'

import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  Users,
  Calendar,
  Stethoscope,
  FileText,
  CreditCard,
  Clock,
  Plus,
  Activity
} from 'lucide-react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ApiEnvelope, apiRequest, clearSession, getAccessToken, getRefreshToken } from '@/lib/api'

const navItems = [
  { name: 'Dashboard', icon: LayoutDashboard, href: '/' },
  { name: 'Patients', icon: Users, href: '/patients' },
  { name: 'Appointments', icon: Calendar, href: '/appointments' },
  { name: 'Clinical Work', icon: FileText, href: '/care' },
  { name: 'Providers', icon: Stethoscope, href: '/providers' },
  { name: 'Departments', icon: FileText, href: '/departments' },
  { name: 'Billing', icon: CreditCard, href: '/billing' },
]

type Appointment = { id: string; patient_id: string; appointment_type: string; scheduled_at: string; status: string }
type Profile = { role: string }
type DashboardOverview = {
  patients: { total: number } | null
  appointments: { today: number; upcoming: number } | null
  providers: { active: number } | null
  billing: { pending: number } | null
}
type AnalyticsOverview = {
  patients: { total_patients: number; active_patients: number; new_patients_this_month: number }
  appointments: { total_appointments: number; scheduled: number; completed: number; cancelled: number; no_show: number }
  revenue: { total_revenue: number; collected: number; pending: number; overdue: number }
  generated_at: string
}

const ANALYTICS_BASE = process.env.NEXT_PUBLIC_ANALYTICS_URL || '/analytics'

function AnalyticsSummary() {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${ANALYTICS_BASE}/overview`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Analytics service returned HTTP ${response.status}.`)
        return await response.json() as AnalyticsOverview
      })
      .then(setOverview)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Analytics service is unavailable.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  return (
    <Card className="mb-8">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-sm font-semibold">Python analytics service · synthetic demo</CardTitle>
        <p className="text-xs text-gray-500">Sample aggregates only. These figures are not live hospital records.</p>
      </CardHeader>
      <CardContent className="grid gap-4 p-4 pt-2 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? <p role="status" className="text-sm text-gray-500">Loading analytics…</p>
          : error ? <p role="alert" className="text-sm text-amber-800">{error}</p>
            : overview && <>
              <div><p className="text-xs text-gray-500">Sample patients</p><p className="text-xl font-bold">{overview.patients.total_patients.toLocaleString()}</p></div>
              <div><p className="text-xs text-gray-500">Sample appointments</p><p className="text-xl font-bold">{overview.appointments.total_appointments.toLocaleString()}</p><p className="text-xs text-gray-500">{overview.appointments.scheduled} scheduled · {overview.appointments.completed} completed</p></div>
              <div><p className="text-xs text-gray-500">Sample collected revenue</p><p className="text-xl font-bold">{new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(overview.revenue.collected)}</p></div>
              <div><p className="text-xs text-gray-500">Sample pending revenue</p><p className="text-xl font-bold">{new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(overview.revenue.pending)}</p></div>
            </>}
      </CardContent>
    </Card>
  )
}

export default function Dashboard() {
  const [signedIn, setSignedIn] = useState(false)
  const [role, setRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [patients, setPatients] = useState<number | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [todayAppointmentCount, setTodayAppointmentCount] = useState<number | null>(null)
  const [upcomingCount, setUpcomingCount] = useState<number | null>(null)
  const [providers, setProviders] = useState<number | null>(null)
  const [pendingBilling, setPendingBilling] = useState<number | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) {
      setLoading(false)
      return
    }

    apiRequest<ApiEnvelope<Profile>>('/auth/me')
      .then(async ({ data: profile }) => {
        setRole(profile.role)
        const roleCanViewAppointments = ['patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'].includes(profile.role)
        const now = new Date()
        const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        const date = [
          dayStart.getFullYear(),
          String(dayStart.getMonth() + 1).padStart(2, '0'),
          String(dayStart.getDate()).padStart(2, '0'),
        ].join('-')
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        const overviewQuery = new URLSearchParams({ date, timezone })
        const appointmentsQuery = new URLSearchParams({
          page: '1',
          limit: '5',
          date_from: dayStart.toISOString(),
          date_to: new Date(dayEnd.getTime() - 1).toISOString(),
        })
        const [overviewResponse, appointmentData] = await Promise.all([
          apiRequest<ApiEnvelope<DashboardOverview>>(`/dashboard/overview?${overviewQuery}`),
          roleCanViewAppointments ? apiRequest<ApiEnvelope<Appointment[]>>(`/appointments?${appointmentsQuery}`) : Promise.resolve(null),
        ])
        const overview = overviewResponse.data
        setPatients(overview.patients?.total ?? null)
        setTodayAppointmentCount(overview.appointments?.today ?? null)
        setUpcomingCount(overview.appointments?.upcoming ?? null)
        setProviders(overview.providers?.active ?? null)
        setPendingBilling(overview.billing?.pending ?? null)
        if (appointmentData) {
          setAppointments(appointmentData.data)
        }
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load dashboard data.'))
      .finally(() => setLoading(false))
  }, [])

  const today = new Date().toDateString()
  const todayAppointments = appointments.filter((appointment) => new Date(appointment.scheduled_at).toDateString() === today)
  const quickActionRoles: Record<string, string[]> = {
    patient: ['Patients', 'Appointments', 'Clinical Work'],
    receptionist: ['Patients', 'Appointments', 'Providers', 'Departments'],
    doctor: ['Patients', 'Appointments', 'Clinical Work', 'Providers'],
    nurse: ['Patients', 'Appointments', 'Clinical Work'],
    laboratory_technician: ['Clinical Work'],
    billing_officer: ['Patients', 'Billing'],
    hospital_administrator: ['Patients', 'Appointments', 'Providers', 'Departments', 'Billing'],
  }
  const quickActions = navItems.slice(1).filter((item) => (quickActionRoles[role] || []).includes(item.name))
  const statCards = [
    { title: 'Total Patients', value: patients === null ? '—' : patients.toLocaleString(), icon: Users },
    { title: "Today's Appointments", value: todayAppointmentCount === null ? '—' : todayAppointmentCount.toString(), icon: Calendar },
    { title: 'Active Providers', value: providers === null ? '—' : providers.toString(), icon: Stethoscope },
    { title: 'Pending Billing', value: pendingBilling === null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(pendingBilling), icon: CreditCard },
  ]

  async function signOut() {
    const refreshToken = getRefreshToken()
    let revokeError = ''
    if (refreshToken) {
      try {
        await apiRequest('/auth/revoke', {
          method: 'POST',
          body: JSON.stringify({ refresh_token: refreshToken }),
        })
      } catch (reason) {
        revokeError = reason instanceof Error ? `Your local session was cleared, but server revocation failed: ${reason.message}` : 'Your local session was cleared, but server revocation failed.'
      }
    }
    clearSession()
    setSignedIn(false)
    if (revokeError) setError(revokeError)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center text-white font-bold">
                MC
              </div>
              <span className="text-xl font-bold text-gray-900 tracking-tight">MediCore</span>
            </div>
            <div className="flex items-center gap-4 text-sm text-gray-600">
              <span className="flex items-center gap-2"><Activity className="h-5 w-5" />{signedIn ? 'Hospital account' : 'Not signed in'}</span>
              {signedIn
                ? <button onClick={signOut} className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700">Sign out</button>
                : <Link href="/login" className="rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700">Sign in</Link>}
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex justify-between items-end mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600 mt-1">
              {signedIn ? 'Live operational data from your hospital.' : 'Sign in to view live hospital data.'}
            </p>
          </div>
          <div className="flex gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href="/appointments" className="flex items-center gap-2">
                <Clock className="w-4 h-4" /> Today&apos;s Schedule
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/appointments/new" className="flex items-center gap-2">
                <Plus className="w-4 h-4" /> New Appointment
              </Link>
            </Button>
          </div>
        </div>

        {error && <p role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((stat) => (
            <Card key={stat.title} className="bg-white border border-gray-200">
              <CardHeader className="flex flex-row items-center justify-between p-4">
                <CardTitle className="text-sm font-medium text-gray-500">{stat.title}</CardTitle>
                <div className="rounded-md bg-primary-50 p-2 text-primary-600">
                  <stat.icon className="w-5 h-5" />
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <span className="text-3xl font-bold text-gray-900">{loading ? '…' : signedIn && !error ? stat.value : '—'}</span>
                <p className="mt-2 text-xs text-gray-500">Live data</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <AnalyticsSummary />

        {/* Quick Actions & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <Card className="bg-white border border-gray-200">
              <CardHeader className="p-4 pb-3">
                <CardTitle className="text-sm font-semibold text-gray-900">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {quickActions.map((item) => (
                    <Link key={item.name} href={item.href} className="group">
                      <Card className="p-4 hover:shadow-md transition border border-gray-100 hover:border-primary-200/50">
                        <div className="w-10 h-10 rounded-lg bg-primary-50 flex items-center justify-center text-primary-600 group-hover:bg-primary-100 transition">
                          <item.icon className="w-5 h-5" />
                        </div>
                        <p className="mt-3 text-sm font-medium text-gray-900">{item.name}</p>
                      </Card>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-6">
            <Card className="bg-white border border-gray-200">
              <CardHeader className="p-4 pb-3">
                <CardTitle className="text-sm font-semibold text-gray-900">Today&apos;s Appointments</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {!signedIn ? <p className="text-sm text-gray-500"><Link href="/login" className="text-primary-700 underline">Sign in</Link> to view appointments.</p>
                  : error ? <p className="text-sm text-red-700">{error}</p>
                    : loading ? <p className="text-sm text-gray-500">Loading…</p>
                      : todayAppointments.length === 0 ? <p className="text-sm text-gray-500">No appointments scheduled for today.</p>
                        : <div className="space-y-3">{todayAppointments.slice(0, 5).map((appointment) => <Link key={appointment.id} href={`/appointments/${appointment.id}`} className="flex items-center gap-3 rounded-lg border border-gray-100 bg-gray-50 p-3 hover:bg-gray-100"><div className="rounded-full bg-blue-100 p-2 text-blue-700"><Clock className="h-4 w-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-gray-900">{appointment.appointment_type}</p><p className="truncate text-xs text-gray-500">Patient {appointment.patient_id} · {new Date(appointment.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p></div><Badge variant="outline" className="text-xs">{appointment.status}</Badge></Link>)}</div>}
              </CardContent>
            </Card>

            <Card className="bg-white border border-gray-200">
              <CardHeader className="p-4 pb-3">
                <CardTitle className="text-sm font-semibold text-gray-900">Quick Stats</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="grid grid-cols-2 gap-4">
                  <div><p className="text-xs text-gray-500">Appointments today</p><p className="text-xl font-bold text-gray-900">{signedIn && !loading && !error ? todayAppointmentCount ?? '—' : '—'}</p></div>
                  <div><p className="text-xs text-gray-500">Upcoming</p><p className="text-xl font-bold text-gray-900">{signedIn && !loading && !error ? upcomingCount ?? '—' : '—'}</p></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
