'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Clock, Plus, Search } from 'lucide-react'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

type Appointment = {
  id: string
  patient_id: string
  provider_id: string
  appointment_type: string
  scheduled_at: string
  duration_minutes: number
  status: string
}

type WaitlistEntry = {
  id: string
  patient_id: string
  provider_id: string | null
  appointment_id?: string | null
  appointment_type: string
  requested_date: string
  time_preference: string
  status: string
}

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([])
  const [role, setRole] = useState('')
  const [appointmentLinks, setAppointmentLinks] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const token = getAccessToken()
    setSignedIn(Boolean(token))
    if (!token) {
      setLoading(false)
      return
    }
    Promise.all([
      apiRequest<ApiEnvelope<Appointment[]>>('/appointments?limit=100'),
      apiRequest<ApiEnvelope<WaitlistEntry[]>>('/appointments/waitlist'),
      apiRequest<ApiEnvelope<{ role: string }>>('/auth/me'),
    ])
      .then(([appointmentsResponse, waitlistResponse, profile]) => {
        setAppointments(appointmentsResponse.data)
        setWaitlist(waitlistResponse.data)
        setRole(profile.data.role)
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load appointments.'))
      .finally(() => setLoading(false))
  }, [])

  async function cancelWaitlistEntry(id: string) {
    setError('')
    try {
      await apiRequest(`/appointments/waitlist/${id}/cancel`, { method: 'POST' })
      setWaitlist((entries) => entries.map((entry) => entry.id === id ? { ...entry, status: 'cancelled' } : entry))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not cancel this waitlist request.')
    }
  }

  async function updateWaitlistEntry(entry: WaitlistEntry, status: 'contacted' | 'booked') {
    setError('')
    const appointmentId = appointmentLinks[entry.id]
    try {
      await apiRequest(`/appointments/waitlist/${entry.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status,
          ...(status === 'booked' ? { appointment_id: appointmentId } : {}),
        }),
      })
      setWaitlist((entries) => entries.map((item) => item.id === entry.id
        ? { ...item, status, appointment_id: status === 'booked' ? appointmentId : null }
        : item))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this waitlist request.')
    }
  }

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return appointments.filter((item) =>
      !needle || `${item.id} ${item.patient_id} ${item.provider_id} ${item.appointment_type} ${item.status}`.toLowerCase().includes(needle)
    )
  }, [appointments, search])

  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
        <div><h1 className="text-3xl font-bold text-gray-900">Appointments</h1><p className="mt-1 text-gray-600">Schedule and manage patient appointments.</p></div>
        <Button asChild size="sm"><Link href="/appointments/new"><Plus className="mr-2 h-4 w-4" />New Appointment</Link></Button>
      </div>
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-sm font-semibold">All Appointments</CardTitle>
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search appointments..." className="rounded-lg border border-gray-200 py-2 pl-10 pr-4 text-sm" /></div>
        </CardHeader>
        <CardContent className="p-0">
          {!signedIn ? <p className="p-6 text-sm text-gray-600">Sign in to view appointments. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p>
            : error ? <p role="alert" className="p-6 text-sm text-red-700">{error}</p>
              : loading ? <p className="p-6 text-sm text-gray-600">Loading appointments…</p>
                : rows.length === 0 ? <p className="p-6 text-sm text-gray-600">{search ? 'No matching appointments.' : 'No appointments found.'}</p>
                  : <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Patient ID</TableHead><TableHead>Provider ID</TableHead><TableHead>Type</TableHead><TableHead>Date &amp; time</TableHead><TableHead>Duration</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>
                    {rows.map((item) => <TableRow key={item.id}><TableCell className="font-mono text-xs">{item.patient_id}</TableCell><TableCell className="font-mono text-xs">{item.provider_id}</TableCell><TableCell>{item.appointment_type}</TableCell><TableCell><Clock className="mr-2 inline h-4 w-4 text-gray-400" />{new Date(item.scheduled_at).toLocaleString()}</TableCell><TableCell>{item.duration_minutes} min</TableCell><TableCell><Badge variant="outline">{item.status}</Badge></TableCell><TableCell><Link href={`/appointments/${item.id}`} className="text-primary-700 hover:underline">View</Link></TableCell></TableRow>)}
                  </TableBody></Table></div>}
        </CardContent>
      </Card>
      {signedIn && <Card>
        <CardHeader><CardTitle className="text-sm font-semibold">Appointment waitlist</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {loading ? <p className="text-sm text-gray-600">Loading waitlist…</p>
            : waitlist.length === 0 ? <p className="text-sm text-gray-600">No waitlist requests.</p>
              : waitlist.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-2 text-sm">
                <span>{entry.appointment_type} · {new Date(`${entry.requested_date}T00:00:00`).toLocaleDateString()} · {entry.time_preference}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{entry.status}</Badge>
                  {['waiting', 'contacted'].includes(entry.status) && <Button size="sm" variant="outline" onClick={() => void cancelWaitlistEntry(entry.id)}>Cancel request</Button>}
                  {['receptionist', 'hospital_administrator'].includes(role) && entry.status === 'waiting' && <Button size="sm" variant="outline" onClick={() => void updateWaitlistEntry(entry, 'contacted')}>Mark contacted</Button>}
                  {['receptionist', 'hospital_administrator'].includes(role) && entry.status === 'contacted' && <>
                    <select aria-label="Appointment to fulfill waitlist request" value={appointmentLinks[entry.id] || ''} onChange={(event) => setAppointmentLinks((current) => ({ ...current, [entry.id]: event.target.value }))} className="rounded border bg-white px-2 py-1">
                      <option value="">Link scheduled appointment</option>
                      {appointments.filter((appointment) => appointment.patient_id === entry.patient_id && (!entry.provider_id || appointment.provider_id === entry.provider_id) && appointment.status === 'scheduled').map((appointment) => <option key={appointment.id} value={appointment.id}>{new Date(appointment.scheduled_at).toLocaleString()} · {appointment.id.slice(0, 8)}</option>)}
                    </select>
                    <Button size="sm" disabled={!appointmentLinks[entry.id]} onClick={() => void updateWaitlistEntry(entry, 'booked')}>Mark booked</Button>
                  </>}
                </span>
              </div>)}
        </CardContent>
      </Card>}
    </div>
  )
}
