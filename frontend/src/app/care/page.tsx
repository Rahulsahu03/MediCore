'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ApiEnvelope, apiRequest, getAccessToken } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

type User = { id: string; role: string }
type Patient = { id: string }
type CareRecord = {
  id: string
  status?: string
  patient_id?: string
  provider_id?: string
  encounter_id?: string
  lab_order_id?: string
  medication_name?: string
  test_name?: string
  result_value?: string
  code?: string
  description?: string
  consent_type?: string
  granted?: boolean
  [key: string]: unknown
}
type CareData = {
  encounters: CareRecord[]
  diagnoses: CareRecord[]
  prescriptions: CareRecord[]
  labOrders: CareRecord[]
  labResults: CareRecord[]
  consents: CareRecord[]
}
type AssistantResponse = {
  data: {
    answer: string
    conversation_id: string
    grounded: boolean
    sources: Array<{ type: string; id: string }>
    disabled: boolean
    error?: string
  }
}

const emptyData: CareData = {
  encounters: [],
  diagnoses: [],
  prescriptions: [],
  labOrders: [],
  labResults: [],
  consents: [],
}

export default function CarePage() {
  const [user, setUser] = useState<User | null>(null)
  const [patient, setPatient] = useState<Patient | null>(null)
  const [data, setData] = useState<CareData>(emptyData)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [assistantQuestion, setAssistantQuestion] = useState('')
  const [assistantAnswer, setAssistantAnswer] = useState<AssistantResponse['data'] | null>(null)
  const [conversationId, setConversationId] = useState('')
  const [assistantLoading, setAssistantLoading] = useState(false)
  const [assistantError, setAssistantError] = useState('')
  const [assistantController, setAssistantController] = useState<AbortController | null>(null)
  const [assistantCorrection, setAssistantCorrection] = useState('')

  const refreshRecords = useCallback(async (role: string) => {
    if (role === 'laboratory_technician') {
      const [labOrders, labResults] = await Promise.all([
        apiRequest<ApiEnvelope<CareRecord[]>>('/lab-orders?limit=100'),
        apiRequest<ApiEnvelope<CareRecord[]>>('/lab-results?limit=100'),
      ])
      setData({ ...emptyData, labOrders: labOrders.data, labResults: labResults.data })
      return
    }

    const [encounters, diagnoses, prescriptions, labOrders, labResults, consents] = await Promise.all([
      apiRequest<ApiEnvelope<CareRecord[]>>('/encounters?limit=100'),
      apiRequest<ApiEnvelope<CareRecord[]>>('/diagnoses?limit=100'),
      apiRequest<ApiEnvelope<CareRecord[]>>('/prescriptions?limit=100'),
      apiRequest<ApiEnvelope<CareRecord[]>>('/lab-orders?limit=100'),
      apiRequest<ApiEnvelope<CareRecord[]>>('/lab-results?limit=100'),
      apiRequest<ApiEnvelope<CareRecord[]>>('/consents?limit=100'),
    ])
    setData({
      encounters: encounters.data,
      diagnoses: diagnoses.data,
      prescriptions: prescriptions.data,
      labOrders: labOrders.data,
      labResults: labResults.data,
      consents: consents.data,
    })
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      if (!getAccessToken()) {
        setLoading(false)
        return
      }
      try {
        const [profile, patients] = await Promise.all([
          apiRequest<ApiEnvelope<User>>('/auth/me'),
          apiRequest<ApiEnvelope<Patient[]>>('/patients?limit=1'),
        ])
        if (!active) return
        setUser(profile.data)
        setPatient(patients.data[0] || null)
        await refreshRecords(profile.data.role)
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load care records.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [refreshRecords])

  async function runAction(key: string, action: () => Promise<void>) {
    setBusy(key)
    setError('')
    try {
      await action()
      if (user) await refreshRecords(user.role)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The requested action failed.')
    } finally {
      setBusy('')
    }
  }

  async function createDiagnosis(event: FormEvent<HTMLFormElement>, encounter: CareRecord) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    await runAction(`diagnosis-${encounter.id}`, async () => {
      await apiRequest('/diagnoses', {
        method: 'POST',
        body: JSON.stringify({
          encounter_id: encounter.id,
          patient_id: encounter.patient_id,
          code: form.get('code'),
          code_system: form.get('code_system'),
          description: form.get('description'),
        }),
      })
      formElement.reset()
    })
  }

  async function createPrescription(event: FormEvent<HTMLFormElement>, encounter: CareRecord) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    await runAction(`prescription-${encounter.id}`, async () => {
      await apiRequest('/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          encounter_id: encounter.id,
          patient_id: encounter.patient_id,
          medication_name: form.get('medication_name'),
          dosage: form.get('dosage'),
          frequency: form.get('frequency'),
          quantity: Number(form.get('quantity')),
          start_date: form.get('start_date'),
        }),
      })
      formElement.reset()
    })
  }

  async function createLabOrder(event: FormEvent<HTMLFormElement>, encounter: CareRecord) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    await runAction(`lab-order-${encounter.id}`, async () => {
      await apiRequest('/lab-orders', {
        method: 'POST',
        body: JSON.stringify({
          encounter_id: encounter.id,
          patient_id: encounter.patient_id,
          ordered_by_provider_id: form.get('provider_id'),
          test_name: form.get('test_name'),
          test_code: form.get('test_code'),
          priority: form.get('priority'),
        }),
      })
      formElement.reset()
    })
  }

  async function createLabResult(event: FormEvent<HTMLFormElement>, order: CareRecord) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    await runAction(`lab-result-${order.id}`, async () => {
      await apiRequest('/lab-results', {
        method: 'POST',
        body: JSON.stringify({
          lab_order_id: order.id,
          result_value: form.get('result_value'),
          unit: form.get('unit'),
          reference_range: form.get('reference_range'),
          is_abnormal: form.get('is_abnormal') === 'true',
          resulted_at: new Date().toISOString(),
        }),
      })
      formElement.reset()
    })
  }

  async function setConsent(consent: CareRecord, granted: boolean) {
    await runAction(`consent-${consent.id}`, async () => {
      await apiRequest(`/consents/${consent.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          granted,
          scope: consent.scope || 'clinical_access',
          expires_at: consent.expires_at || null,
        }),
      })
    })
  }

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAssistantError('')
    setAssistantLoading(true)
    const controller = new AbortController()
    setAssistantController(controller)
    try {
      const selectedPatient = user?.role === 'patient'
        ? patient?.id
        : (event.currentTarget.elements.namedItem('assistant_patient') as HTMLSelectElement | null)?.value
      const response = await apiRequest<AssistantResponse>('/ai/ask', {
        method: 'POST',
        body: JSON.stringify({
          question: assistantQuestion,
          patient_id: selectedPatient || undefined,
          conversation_id: conversationId || undefined,
        }),
        signal: controller.signal,
      })
      setAssistantAnswer(response.data)
      setConversationId(response.data.conversation_id)
      setAssistantQuestion('')
    } catch (reason) {
      if (!controller.signal.aborted) {
        setAssistantError(reason instanceof Error ? reason.message : 'Assistant request failed.')
      }
    } finally {
      setAssistantLoading(false)
      setAssistantController(null)
    }
  }

  async function sendAssistantFeedback(helpful: boolean) {
    if (!conversationId) return
    setAssistantError('')
    try {
      await apiRequest('/ai/feedback', {
        method: 'POST',
        body: JSON.stringify({ conversation_id: conversationId, helpful, correction: assistantCorrection }),
      })
    } catch (reason) {
      setAssistantError(reason instanceof Error ? reason.message : 'Could not save feedback.')
    }
  }

  if (!getAccessToken()) {
    return <main className="mx-auto max-w-3xl p-6"><Card><CardContent className="p-6">Sign in to view your care workspace. <Link className="text-primary-700 underline" href="/login">Sign in</Link></CardContent></Card></main>
  }

  const clinician = user?.role === 'doctor' || user?.role === 'nurse' || user?.role === 'hospital_administrator'
  const laboratoryTechnician = user?.role === 'laboratory_technician'

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <header><h1 className="text-3xl font-bold text-gray-900">{laboratoryTechnician ? 'Laboratory work' : 'Care workspace'}</h1><p className="mt-1 text-gray-600">Records are loaded from the authorized MediCore API.</p></header>
      {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p role="status">Loading care records…</p> : (
        <>
        {user && ['patient', 'doctor', 'nurse', 'hospital_administrator'].includes(user.role) && <Card>
          <CardHeader><CardTitle>AI workflow assistant</CardTitle><p className="text-sm text-gray-500">Optional assistance only; it cannot change records or replace clinical judgment.</p></CardHeader>
          <CardContent className="space-y-4">
            <form className="space-y-3" onSubmit={(event) => void askAssistant(event)}>
              {user.role === 'patient' ? <p className="text-sm text-gray-600">Questions about your own authorized record only.</p> : (
                <label className="block text-sm font-medium">Patient context (optional)
                  <select name="assistant_patient" defaultValue="" className="mt-1 w-full rounded border bg-white p-2">
                    <option value="">No patient record context</option>
                    {Array.from(new Set(data.encounters.map((item) => item.patient_id).filter((value): value is string => Boolean(value)))).map((patientId) => <option key={patientId} value={patientId}>{patientId}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-sm font-medium">Question
                <textarea value={assistantQuestion} onChange={(event) => setAssistantQuestion(event.target.value)} required maxLength={1000} rows={3} className="mt-1 w-full rounded border p-2" placeholder="Ask a workflow or record-summary question…" />
              </label>
              <div className="flex gap-2">
                <Button disabled={assistantLoading || !assistantQuestion.trim()}>{assistantLoading ? 'Working…' : 'Ask assistant'}</Button>
                {assistantLoading && <Button type="button" variant="outline" onClick={() => assistantController?.abort()}>Cancel</Button>}
              </div>
            </form>
            {assistantError && <p role="alert" className="text-sm text-red-700">{assistantError}</p>}
            {assistantAnswer && <div className="space-y-3 rounded-md border bg-gray-50 p-4">
              <p className="whitespace-pre-wrap text-sm text-gray-800">{assistantAnswer.answer}</p>
              <p className="text-xs text-gray-500">{assistantAnswer.grounded ? 'Grounded in authorized records.' : 'Not grounded in patient records.'} Suggestions are not verified medical facts.</p>
              {assistantAnswer.sources.length > 0 && <ul className="text-xs text-gray-600">{assistantAnswer.sources.map((source) => <li key={`${source.type}-${source.id}`}>Source: {source.type} · {source.id}</li>)}</ul>}
              <label className="block text-xs font-medium text-gray-600">Correction or feedback
                <textarea value={assistantCorrection} onChange={(event) => setAssistantCorrection(event.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded border p-2 text-sm" placeholder="Optional correction; avoid unnecessary patient identifiers." />
              </label>
              <div className="flex items-center gap-2 text-sm"><span>Was this helpful?</span><Button type="button" size="sm" variant="outline" onClick={() => void sendAssistantFeedback(true)}>Yes</Button><Button type="button" size="sm" variant="outline" onClick={() => void sendAssistantFeedback(false)}>No</Button></div>
            </div>}
          </CardContent>
        </Card>}
        <div className="grid gap-6 lg:grid-cols-2">
          {!laboratoryTechnician && (
            <Card>
              <CardHeader><CardTitle>Encounters</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {data.encounters.length === 0 ? <p className="text-sm text-gray-500">No encounters found.</p> : data.encounters.map((encounter) => (
                  <div key={encounter.id} className="space-y-3 rounded-md border p-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm">{String(encounter.encounter_type || 'Encounter')} · Patient {encounter.patient_id}</span><Badge variant="outline">{encounter.status}</Badge></div>
                    {clinician && encounter.status && ['scheduled', 'arrived', 'in_progress'].includes(encounter.status) && (
                      <Button size="sm" variant="outline" disabled={busy === `encounter-${encounter.id}`} onClick={() => {
                        const next = { scheduled: 'arrived', arrived: 'in_progress', in_progress: 'completed' }[encounter.status || '']
                        if (next) void runAction(`encounter-${encounter.id}`, async () => {
                          await apiRequest(`/encounters/${encounter.id}`, { method: 'PUT', body: JSON.stringify({ status: next }) })
                        })
                      }}>Advance to {({ scheduled: 'arrived', arrived: 'in progress', in_progress: 'completed' } as Record<string, string>)[encounter.status] || 'next state'}</Button>
                    )}
                    {user?.role === 'doctor' && encounter.status === 'in_progress' && (
                      <div className="grid gap-3 md:grid-cols-2">
                        <form className="space-y-2 rounded bg-gray-50 p-3" onSubmit={(event) => void createDiagnosis(event, encounter)}>
                          <p className="text-sm font-medium">Add diagnosis</p>
                          <input name="code" required maxLength={20} placeholder="Code" className="w-full rounded border p-2 text-sm" />
                          <input name="code_system" required maxLength={20} placeholder="Code system" className="w-full rounded border p-2 text-sm" />
                          <input name="description" required maxLength={500} placeholder="Clinical description" className="w-full rounded border p-2 text-sm" />
                          <Button size="sm" disabled={busy === `diagnosis-${encounter.id}`}>Save diagnosis</Button>
                        </form>
                        <form className="space-y-2 rounded bg-gray-50 p-3" onSubmit={(event) => void createPrescription(event, encounter)}>
                          <p className="text-sm font-medium">Create prescription</p>
                          <input name="medication_name" required maxLength={200} placeholder="Medication" className="w-full rounded border p-2 text-sm" />
                          <input name="dosage" required maxLength={100} placeholder="Dosage" className="w-full rounded border p-2 text-sm" />
                          <input name="frequency" required maxLength={100} placeholder="Frequency" className="w-full rounded border p-2 text-sm" />
                          <div className="flex gap-2"><input name="quantity" type="number" min="1" required placeholder="Quantity" className="w-1/2 rounded border p-2 text-sm" /><input name="start_date" type="date" required className="w-1/2 rounded border p-2 text-sm" /></div>
                          <Button size="sm" disabled={busy === `prescription-${encounter.id}`}>Save prescription</Button>
                        </form>
                      </div>
                    )}
                    {clinician && encounter.status === 'in_progress' && (
                      <form className="grid gap-2 rounded bg-gray-50 p-3 sm:grid-cols-4" onSubmit={(event) => void createLabOrder(event, encounter)}>
                        <input type="hidden" name="provider_id" value={encounter.provider_id || ''} readOnly />
                        <input name="test_name" required maxLength={200} placeholder="Lab test" className="rounded border p-2 text-sm" />
                        <input name="test_code" required maxLength={50} placeholder="Test code" className="rounded border p-2 text-sm" />
                        <select name="priority" className="rounded border bg-white p-2 text-sm"><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">Stat</option></select>
                        <Button size="sm" disabled={busy === `lab-order-${encounter.id}`}>Order lab test</Button>
                      </form>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {!laboratoryTechnician && <Card>
            <CardHeader><CardTitle>Diagnoses and prescriptions</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <section><h2 className="mb-2 text-sm font-medium">Diagnoses</h2>{data.diagnoses.length ? data.diagnoses.map((item) => <p key={item.id} className="border-b py-2 text-sm">{item.code} · {item.description}</p>) : <p className="text-sm text-gray-500">No diagnoses found.</p>}</section>
              <section><h2 className="mb-2 text-sm font-medium">Prescriptions</h2>{data.prescriptions.length ? data.prescriptions.map((item) => <p key={item.id} className="border-b py-2 text-sm">{item.medication_name} · {item.status}</p>) : <p className="text-sm text-gray-500">No prescriptions found.</p>}</section>
            </CardContent>
          </Card>}

          {(clinician || laboratoryTechnician) && <Card>
            <CardHeader><CardTitle>Lab orders</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.labOrders.length === 0 ? <p className="text-sm text-gray-500">No lab orders found.</p> : data.labOrders.map((order) => (
                <div key={order.id} className="space-y-2 rounded border p-3">
                  <div className="flex items-center justify-between"><span className="text-sm">{order.test_name} · Patient {order.patient_id}</span><Badge variant="outline">{order.status}</Badge></div>
                  {laboratoryTechnician && ['ordered', 'collected'].includes(order.status || '') && (
                    <Button size="sm" variant="outline" disabled={busy === `order-${order.id}`} onClick={() => {
                      const status = order.status === 'ordered' ? 'collected' : 'in_progress'
                      void runAction(`order-${order.id}`, async () => {
                        await apiRequest(`/lab-orders/${order.id}`, { method: 'PUT', body: JSON.stringify({ status }) })
                      })
                    }}>Mark {order.status === 'ordered' ? 'collected' : 'in progress'}</Button>
                  )}
                  {laboratoryTechnician && order.status === 'in_progress' && (
                    <form className="grid gap-2 sm:grid-cols-2" onSubmit={(event) => void createLabResult(event, order)}>
                      <input name="result_value" required maxLength={500} placeholder="Result value" className="rounded border p-2 text-sm" />
                      <input name="unit" maxLength={50} placeholder="Unit" className="rounded border p-2 text-sm" />
                      <input name="reference_range" maxLength={100} placeholder="Reference range" className="rounded border p-2 text-sm" />
                      <select name="is_abnormal" className="rounded border bg-white p-2 text-sm"><option value="false">Not flagged</option><option value="true">Flag abnormal</option></select>
                      <Button size="sm" disabled={busy === `lab-result-${order.id}`}>Record result</Button>
                    </form>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>}

          {(clinician || user?.role === 'patient') && <Card>
            <CardHeader><CardTitle>Lab results</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {data.labResults.length ? data.labResults.map((item) => <p key={item.id} className="border-b py-2 text-sm">{item.result_value} {String(item.unit || '')} · Patient {item.patient_id}</p>) : <p className="text-sm text-gray-500">No lab results found.</p>}
            </CardContent>
          </Card>}

          {user?.role === 'patient' && <Card>
            <CardHeader><CardTitle>Consent choices</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {!patient ? <p className="text-sm text-gray-500">Your patient profile is not linked.</p> : <>
                {data.consents.map((consent) => <div key={consent.id} className="flex items-center justify-between border-b py-2 text-sm">
                  <span>{consent.consent_type}</span>
                  <Button size="sm" variant="outline" disabled={busy === `consent-${consent.id}`} onClick={() => void setConsent(consent, !consent.granted)}>{consent.granted ? 'Revoke' : 'Grant'}</Button>
                </div>)}
                {!data.consents.some((item) => item.consent_type === 'clinical_access' && item.granted) && <Button disabled={busy === 'grant-consent'} onClick={() => void runAction('grant-consent', async () => {
                  await apiRequest('/consents', { method: 'POST', body: JSON.stringify({ patient_id: patient.id, consent_type: 'clinical_access', granted: true, scope: 'clinical_access' }) })
                })}>Grant clinical access consent</Button>}
                {!data.consents.some((item) => item.consent_type === 'ai_processing' && item.granted) && <Button variant="outline" disabled={busy === 'grant-ai-consent'} onClick={() => void runAction('grant-ai-consent', async () => {
                  await apiRequest('/consents', { method: 'POST', body: JSON.stringify({ patient_id: patient.id, consent_type: 'ai_processing', granted: true, scope: 'external_ai_processing' }) })
                })}>Consent to external AI processing</Button>}
              </>}
            </CardContent>
          </Card>}
        </div>
        </>
      )}
    </main>
  )
}
