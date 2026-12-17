'use client'

import { FormEvent, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiEnvelope, apiRequest } from '@/lib/api'

type Patient = { id: string; first_name: string; last_name: string }
type Provider = { id: string; first_name: string; last_name: string; specialty: string }
type User = { role: string }
type AvailabilitySlot = { starts_at: string; local_time: string; timezone: string }
type ProviderSchedule = { id: string; day_of_week: number; start_time: string; end_time: string; timezone: string }

export default function NewAppointmentPage() {
  const router = useRouter()
  const [patients, setPatients] = useState<Patient[]>([])
  const [providers, setProviders] = useState<Provider[]>([])
  const [user, setUser] = useState<User | null>(null)
  const [scheduleProviderId, setScheduleProviderId] = useState('')
  const [providerSchedules, setProviderSchedules] = useState<ProviderSchedule[]>([])
  const [providerId, setProviderId] = useState('')
  const [patientId, setPatientId] = useState('')
  const [appointmentType, setAppointmentType] = useState('')
  const [date, setDate] = useState('')
  const [duration, setDuration] = useState(30)
  const [timePreference, setTimePreference] = useState('any')
  const [scheduleTimezone, setScheduleTimezone] = useState('UTC')
  const [slots, setSlots] = useState<AvailabilitySlot[]>([])
  const [availabilityVersion, setAvailabilityVersion] = useState(0)
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [scheduleMessage, setScheduleMessage] = useState('')
  const [waitlistMessage, setWaitlistMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setScheduleTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  }, [])

  useEffect(() => {
    Promise.all([
      apiRequest<ApiEnvelope<Patient[]>>('/patients?limit=100'),
      apiRequest<ApiEnvelope<Provider[]>>('/providers?limit=100'),
      apiRequest<ApiEnvelope<User>>('/auth/me'),
    ])
      .then(([patientResponse, providerResponse, profile]) => {
        setPatients(patientResponse.data)
        setProviders(providerResponse.data)
        setUser(profile.data)
        setScheduleProviderId(providerResponse.data[0]?.id || '')
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load patients and providers.'))
  }, [])

  useEffect(() => {
    if (user?.role !== 'hospital_administrator' || !scheduleProviderId) {
      setProviderSchedules([])
      return
    }
    const controller = new AbortController()
    const params = new URLSearchParams({ provider_id: scheduleProviderId })
    apiRequest<ApiEnvelope<ProviderSchedule[]>>(`/appointments/availability/schedules?${params}`, { signal: controller.signal })
      .then((response) => setProviderSchedules(response.data))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load provider hours.')
      })
    return () => controller.abort()
  }, [user?.role, scheduleProviderId, availabilityVersion])

  useEffect(() => {
    if (!providerId || !date) {
      setSlots([])
      return
    }
    const controller = new AbortController()
    setAvailabilityLoading(true)
    const params = new URLSearchParams({
      provider_id: providerId,
      date,
      duration_minutes: String(duration),
    })
    apiRequest<ApiEnvelope<AvailabilitySlot[]>>(`/appointments/availability?${params}`, { signal: controller.signal })
      .then((response) => setSlots(response.data))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setSlots([])
          setError(reason instanceof Error ? reason.message : 'Could not load available times.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setAvailabilityLoading(false)
      })
    return () => controller.abort()
  }, [providerId, date, duration, availabilityVersion])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const selectedSlot = new Date(String(form.get('slot')))
    if (Number.isNaN(selectedSlot.getTime())) {
      setError('Choose an available appointment time.')
      setBusy(false)
      return
    }

    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: form.get('patient_id'),
          provider_id: form.get('provider_id'),
          appointment_type: form.get('appointment_type'),
          scheduled_at: selectedSlot.toISOString(),
          duration_minutes: Number(form.get('duration_minutes')),
          reason: form.get('reason') || undefined,
          idempotency_key: crypto.randomUUID(),
        }),
      })
      router.push('/appointments')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not schedule appointment.')
    } finally {
      setBusy(false)
    }
  }

  async function saveAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setScheduleMessage('')
    const form = new FormData(event.currentTarget)
    try {
      await apiRequest('/appointments/availability', {
        method: 'POST',
        body: JSON.stringify({
          provider_id: scheduleProviderId,
          day_of_week: Number(form.get('day_of_week')),
          start_time: form.get('start_time'),
          end_time: form.get('end_time'),
          timezone: form.get('timezone'),
        }),
      })
      setScheduleMessage('Provider hours saved.')
      setAvailabilityVersion((version) => version + 1)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save provider hours.')
    }
  }

  async function removeAvailability(scheduleId: string) {
    setError('')
    try {
      await apiRequest(`/appointments/availability/${scheduleId}`, { method: 'DELETE' })
      setAvailabilityVersion((version) => version + 1)
      setScheduleMessage('Provider hours removed.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not remove provider hours.')
    }
  }

  async function joinWaitlist() {
    setError('')
    setWaitlistMessage('')
    try {
      await apiRequest('/appointments/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          patient_id: patientId,
          provider_id: providerId,
          appointment_type: appointmentType,
          requested_date: date,
          time_preference: timePreference,
        }),
      })
      setWaitlistMessage('Request added. Hospital staff must contact you to confirm an appointment.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not join the appointment waitlist.')
    }
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      {user?.role === 'hospital_administrator' && <Card className="mb-6">
        <CardHeader><CardTitle>Set provider weekly hours</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={(event) => void saveAvailability(event)} className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Provider
              <select name="schedule_provider_id" required value={scheduleProviderId} onChange={(event) => setScheduleProviderId(event.target.value)} className="mt-1 block w-full rounded-md border px-3 py-2"><option value="">Select provider</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.first_name} {provider.last_name}</option>)}</select>
            </label>
            <label className="text-sm font-medium">Day of week
              <select name="day_of_week" className="mt-1 block w-full rounded-md border px-3 py-2">{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day, index) => <option key={day} value={index}>{day}</option>)}</select>
            </label>
            <label className="text-sm font-medium">Starts
              <input name="start_time" type="time" required defaultValue="09:00" className="mt-1 block w-full rounded-md border px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Ends
              <input name="end_time" type="time" required defaultValue="17:00" className="mt-1 block w-full rounded-md border px-3 py-2" />
            </label>
            <label className="text-sm font-medium sm:col-span-2">IANA timezone
              <input name="timezone" required maxLength={64} value={scheduleTimezone} onChange={(event) => setScheduleTimezone(event.target.value)} className="mt-1 block w-full rounded-md border px-3 py-2" placeholder="America/New_York" />
            </label>
            <Button type="submit" className="sm:col-span-2">Save weekly hours</Button>
            {scheduleMessage && <p role="status" className="text-sm text-green-700 sm:col-span-2">{scheduleMessage}</p>}
          </form>
          <div className="mt-5 space-y-2 border-t pt-4">
            <h2 className="text-sm font-semibold">Current weekly hours</h2>
            {providerSchedules.length === 0 ? <p className="text-sm text-gray-500">No hours configured for this provider.</p>
              : providerSchedules.map((schedule) => <div key={schedule.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
                <span>{['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][schedule.day_of_week]} · {schedule.start_time.slice(0, 5)}–{schedule.end_time.slice(0, 5)} · {schedule.timezone}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => void removeAvailability(schedule.id)}>Remove</Button>
              </div>)}
          </div>
        </CardContent>
      </Card>}
      <Card>
        <CardHeader><CardTitle>Schedule Appointment</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">Patient
              <select name="patient_id" required value={patientId} onChange={(event) => setPatientId(event.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="">Select patient</option>{patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.first_name} {patient.last_name}</option>)}</select>
            </label>
            <label className="text-sm font-medium text-gray-700">Provider
              <select name="provider_id" required value={providerId} onChange={(event) => setProviderId(event.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="">Select provider</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.first_name} {provider.last_name} — {provider.specialty}</option>)}</select>
            </label>
            <label className="text-sm font-medium text-gray-700">Appointment type
              <input name="appointment_type" required maxLength={50} value={appointmentType} onChange={(event) => setAppointmentType(event.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Date (provider local time)
              <input name="date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Duration (minutes)
              <input name="duration_minutes" type="number" min={15} max={480} value={duration} onChange={(event) => setDuration(Number(event.target.value))} required className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium text-gray-700">Available time
              <select name="slot" required disabled={availabilityLoading || !slots.length} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="">{availabilityLoading ? 'Loading times…' : slots.length ? 'Select an available time' : 'No published times for this date'}</option>{slots.map((slot) => <option key={slot.starts_at} value={slot.starts_at}>{slot.local_time} ({slot.timezone})</option>)}</select>
            </label>
            <label className="text-sm font-medium text-gray-700 sm:col-span-2">
              Reason
              <textarea name="reason" rows={3} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label>
            {providerId && date && !availabilityLoading && slots.length === 0 && <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 sm:col-span-2">
              <p className="text-sm text-amber-900">No available times are published for this provider and date.</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select aria-label="Preferred time of day" value={timePreference} onChange={(event) => setTimePreference(event.target.value)} className="rounded-md border bg-white px-3 py-2 text-sm">
                  <option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option>
                </select>
                <Button type="button" variant="outline" disabled={!patientId || !appointmentType.trim()} onClick={() => void joinWaitlist()}>Join waitlist</Button>
              </div>
              {waitlistMessage && <p role="status" className="text-sm text-green-800">{waitlistMessage}</p>}
            </div>}
            <div className="flex gap-3 sm:col-span-2">
              <Button type="submit" disabled={busy || availabilityLoading || !slots.length || !patients.length || !providers.length}>{busy ? 'Scheduling…' : 'Schedule'}</Button>
              <Button asChild variant="outline"><Link href="/appointments">Cancel</Link></Button>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
