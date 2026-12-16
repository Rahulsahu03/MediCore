'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { FileText, Search, Plus, Users } from 'lucide-react'
import Link from 'next/link'

const departments = [
  { id: 'D-001', name: 'Cardiology', head: 'Dr. Sarah Chen', staff: '24', patients: '450', description: 'Heart and cardiovascular care' },
  { id: 'D-002', name: 'Neurology', head: 'Dr. Emily Watson', staff: '18', patients: '310', description: 'Brain and nervous system disorders' },
  { id: 'D-003', name: 'Pediatrics', head: 'Dr. James Wilson', staff: '22', patients: '520', description: 'Children’s health and development' },
  { id: 'D-004', name: 'Oncology', head: 'Dr. Lisa Park', staff: '16', patients: '180', description: 'Cancer treatment and care' },
  { id: 'D-005', name: 'Emergency', head: 'Dr. Robert Davis', staff: '35', patients: '890', description: '24/7 emergency and trauma care' },
]

export default function DepartmentsPage() {
  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col lg:flex-row justify-between items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Departments</h1>
          <p className="text-gray-600 mt-1">
            Manage hospital departments and their staff.
          </p>
        </div>
        <Button asChild className="flex items-center gap-2">
          <Link href="/departments/new">
            <Button>
              <Plus className="w-4 h-4" /> New Department
            </Button>
          </Link>
        </Button>
      </div>

      <Card className="p-0 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between p-4 pb-3">
          <CardTitle className="text-sm font-semibold text-gray-900">All Departments</CardTitle>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search departments..."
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
                    Department
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Head of Department
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Staff
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Patients
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((dept) => (
                  <TableRow
                    key={dept.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                          <FileText className="w-5 h-5 text-primary-600" />
                        </div>
                        <p className="text-sm font-medium text-gray-900">{dept.name}</p>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                          <Users className="w-5 h-5 text-blue-600" />
                        </div>
                        <p className="text-sm font-medium text-gray-900">{dept.head}</p>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{dept.staff}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{dept.patients}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{dept.description}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        href={`/departments/${dept.id}`}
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
