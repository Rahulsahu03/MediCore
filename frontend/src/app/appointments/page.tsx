'use client'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Calendar,
  User,
  Stethoscope,
  Clock,
  Search,
  Plus,
  Filter,
} from 'lucide-react'
import Link from 'next/link'

const appointments = [
  {
    id: 'A-1001',
    patient: 'John Smith',
    provider: 'Dr. Sarah Chen',
    type: 'Consultation',
    date: '2026-12-16T09:00:00Z',
    status: 'Scheduled',
    reason: 'General checkup',
  },
  {
    id: 'A-1002',
    patient: 'Maria Garcia',
    provider: 'Dr. Michael Roberts',
    type: 'Follow-up',
    date: '2026-12-16T10:00:00Z',
    status: 'Scheduled',
    reason: 'Diabetes management',
  },
  {
    id: 'A-1003',
    patient: 'Robert Johnson',
    provider: 'Dr. Emily Watson',
    type: 'Consultation',
    date: '2026-12-16T11:00:00Z',
    status: 'Pending',
    reason: 'Hypertension review',
  },
  {
    id: 'A-1004',
    patient: 'Emily Chen',
    provider: 'Dr. Sarah Chen',
    type: 'Follow-up',
    date: '2026-12-16T14:00:00Z',
    status: 'Completed',
    reason: 'Post-surgery check',
  },
]

export default function AppointmentsPage() {
  const statusColor = (status: string) => {
    switch (status) {
      case 'Scheduled':
        return 'bg-blue-100 text-blue-700'
      case 'Pending':
        return 'bg-yellow-100 text-yellow-700'
      case 'Completed':
        return 'bg-green-100 text-green-700'
      case 'Cancelled':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col lg:flex-row justify-between items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Appointments</h1>
          <p className="text-gray-600 mt-1">
            Schedule and manage patient appointments.
          </p>
        </div>
        <Button asChild className="flex items-center gap-2">
          <Link href="/appointments/new">
            <Button>
              <Plus className="w-4 h-4" /> New Appointment
            </Button>
          </Link>
        </Button>
      </div>

      <Card className="p-0 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between p-4 pb-3">
          <CardTitle className="text-sm font-semibold text-gray-900">All Appointments</CardTitle>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search appointments..."
              className="pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50 border-b border-gray-200">
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    ID
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Patient
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Provider
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date & Time
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((appt) => (
                  <TableRow
                    key={appt.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm font-mono text-gray-900">{appt.id}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                          <User className="w-5 h-5 text-primary-600" />
                        </div>
                        <p className="text-sm font-medium text-gray-900">{appt.patient}</p>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                          <Stethoscope className="w-5 h-5 text-blue-600" />
                        </div>
                        <p className="text-sm font-medium text-gray-900">{appt.provider}</p>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{appt.type}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <Clock className="w-4 h-4 text-gray-400" />
                        <span className="text-sm text-gray-500">
                          {new Date(appt.date).toLocaleDateString('en-US', {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <Badge variant={statusColor(appt.status) as any}>
                        {appt.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        href={`/appointments/${appt.id}`}
                        className="text-primary-600 hover:text-primary-900"
                      >
                        View Details
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
