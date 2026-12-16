'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  User,
  Search,
  Plus,
  Filter,
  Download,
  Print,
  Phone,
  Mail,
  MapPin,
  ChevronRight,
} from 'lucide-react'
import Link from 'next/link'

export default function PatientsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between items-end gap-4 px-4 py-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Patients</h1>
          <p className="text-gray-600 mt-1">
            Manage patient records, demographics, and medical history.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="flex items-center gap-2 text-gray-600">
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" className="flex items-center gap-2 text-gray-600">
            <Print className="w-4 h-4" /> Print
          </Button>
          <Button asChild className="flex items-center gap-2">
            <Link href="/patients/new">
              <Button>
                <Plus className="w-4 h-4" /> New Patient
              </Button>
            </Link>
          </Button>
        </div>
      </div>

      <Card className="p-0 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between p-4 pb-3">
          <CardTitle className="text-sm font-semibold text-gray-900">All Patients</CardTitle>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search patients..."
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
                    Patient
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    MRN
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date of Birth
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Gender
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Contact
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
                {[
                  {
                    id: '1',
                    name: 'John Smith',
                    mrn: 'MRN-001234',
                    dob: '1985-03-15',
                    gender: 'Male',
                    phone: '+1 (555) 123-4567',
                    email: 'john.smith@email.com',
                    status: 'Active',
                  },
                  {
                    id: '2',
                    name: 'Maria Garcia',
                    mrn: 'MRN-001235',
                    dob: '1992-07-22',
                    gender: 'Female',
                    phone: '+1 (555) 234-5678',
                    email: 'maria.garcia@email.com',
                    status: 'Active',
                  },
                  {
                    id: '3',
                    name: 'Robert Johnson',
                    mrn: 'MRN-001236',
                    dob: '1978-11-08',
                    gender: 'Male',
                    phone: '+1 (555) 345-6789',
                    email: 'robert.j@email.com',
                    status: 'Inactive',
                  },
                  {
                    id: '4',
                    name: 'Emily Chen',
                    mrn: 'MRN-001237',
                    dob: '2001-05-30',
                    gender: 'Female',
                    phone: '+1 (555) 456-7890',
                    email: 'emily.chen@email.com',
                    status: 'Active',
                  },
                ].map((patient) => (
                  <TableRow
                    key={patient.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                          <User className="w-5 h-5 text-primary-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{patient.name}</p>
                          <p className="text-xs text-gray-500">{patient.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-900 font-mono">{patient.mrn}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{patient.dob}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <Badge variant="outline">{patient.gender}</Badge>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{patient.phone}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <Badge
                        variant={
                          patient.status === 'Active' ? 'default' : 'secondary'
                        }
                      >
                        {patient.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        href={`/patients/${patient.id}`}
                        className="text-primary-600 hover:text-primary-900 hover:underline flex items-center gap-1"
                      >
                        View Details <ChevronRight className="w-3 h-3" />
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
