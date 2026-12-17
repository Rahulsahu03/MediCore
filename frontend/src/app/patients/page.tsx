'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Download, Plus, Printer, Search, User } from 'lucide-react'
import { apiRequest, getAccessToken, ApiEnvelope } from '@/lib/api'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

type Patient = {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string | null
  date_of_birth: string
  gender: string | null
}

export default function PatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([])
  const [search, setSearch] = useState('')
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

    apiRequest<ApiEnvelope<Patient[]>>('/patients?limit=100')
      .then((response) => setPatients(response.data))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Unable to load patients.'))
      .finally(() => setLoading(false))
  }, [])

  const filteredPatients = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return patients
    return patients.filter((patient) =>
      `${patient.first_name} ${patient.last_name} ${patient.email} ${patient.phone || ''}`.toLowerCase().includes(needle)
    )
  }, [patients, search])

  function exportCsv() {
    const rows = [
      ['First name', 'Last name', 'Email', 'Phone', 'Date of birth', 'Gender'],
      ...filteredPatients.map((patient) => [
        patient.first_name, patient.last_name, patient.email, patient.phone || '',
        patient.date_of_birth, patient.gender || '',
      ]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'medicore-patients.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col lg:flex-row justify-between items-start gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Patients</h1>
          <p className="text-gray-600 mt-1">Manage patient records, demographics, and medical history.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!patients.length}><Download className="w-4 h-4 mr-2" />Export CSV</Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}><Printer className="w-4 h-4 mr-2" />Print</Button>
          <Button asChild size="sm"><Link href="/patients/new"><Plus className="w-4 h-4 mr-2" />New Patient</Link></Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4">
          <CardTitle className="text-sm font-semibold">All Patients</CardTitle>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} type="search" placeholder="Search patients..." className="pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {!signedIn ? (
            <p className="p-6 text-sm text-gray-600">Sign in with an authorized hospital account to view patient records. <Link className="text-primary-700 underline" href="/login">Sign in</Link></p>
          ) : error ? (
            <p role="alert" className="p-6 text-sm text-red-700">{error}</p>
          ) : loading ? (
            <p className="p-6 text-sm text-gray-600">Loading patients…</p>
          ) : filteredPatients.length === 0 ? (
            <p className="p-6 text-sm text-gray-600">{search ? 'No patients match your search.' : 'No patient records found.'}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow><TableHead>Patient</TableHead><TableHead>Date of birth</TableHead><TableHead>Gender</TableHead><TableHead>Phone</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {filteredPatients.map((patient) => (
                    <TableRow key={patient.id}>
                      <TableCell><div className="flex items-center gap-3"><span className="rounded-full bg-primary-100 p-2 text-primary-700"><User className="h-4 w-4" /></span><div><p className="font-medium text-gray-900">{patient.first_name} {patient.last_name}</p><p className="text-xs text-gray-500">{patient.email}</p></div></div></TableCell>
                      <TableCell>{patient.date_of_birth?.slice(0, 10) || '—'}</TableCell>
                      <TableCell>{patient.gender ? <Badge variant="outline">{patient.gender}</Badge> : '—'}</TableCell>
                      <TableCell>{patient.phone || '—'}</TableCell>
                      <TableCell><Link href={`/patients/${patient.id}`} className="text-primary-700 hover:underline">View details</Link></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
