'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Stethoscope, User, Search, Plus, Filter, Clock } from 'lucide-react'
import Link from 'next/link'

const providers = [
  {
    id: 'P-001',
    name: 'Dr. Sarah Chen',
    specialty: 'Cardiology',
    department: 'Cardiovascular',
    status: 'Active',
    patients: '142',
    rating: '4.9',
  },
  {
    id: 'P-002',
    name: 'Dr. Michael Roberts',
    specialty: 'Endocrinology',
    department: 'Internal Medicine',
    status: 'Active',
    patients: '98',
    rating: '4.8',
  },
  {
    id: 'P-003',
    name: 'Dr. Emily Watson',
    specialty: 'Neurology',
    department: 'Neurosciences',
    status: 'Active',
    patients: '115',
    rating: '4.7',
  },
  {
    id: 'P-004',
    name: 'Dr. James Wilson',
    specialty: 'Pediatrics',
    department: 'Pediatrics',
    status: 'On Leave',
    patients: '87',
    rating: '4.9',
  },
]

export default function ProvidersPage() {
  return (
    <div className="space-y-6 px-4 py-6">
      <div className="flex flex-col lg:flex-row justify-between items-end gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Providers</h1>
          <p className="text-gray-600 mt-1">
            Manage healthcare providers and their credentials.
          </p>
        </div>
        <Button asChild className="flex items-center gap-2">
          <Link href="/providers/new">
            <Button>
              <Plus className="w-4 h-4" /> New Provider
            </Button>
          </Link>
        </Button>
      </div>

      <Card className="p-0 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between p-4 pb-3">
          <CardTitle className="text-sm font-semibold text-gray-900">All Providers</CardTitle>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search providers..."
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
                    Provider
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Specialty
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Department
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Patients
                  </TableHead>
                  <TableHead className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Rating
                  </TableHead>
                  <TableHead className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {providers.map((provider) => (
                  <TableRow
                    key={provider.id}
                    className="border-b border-gray-100 hover:bg-gray-50 transition-colors"
                  >
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                          <Stethoscope className="w-5 h-5 text-primary-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{provider.name}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{provider.specialty}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-500">{provider.department}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <Badge
                        variant={
                          provider.status === 'Active' ? 'default' : 'secondary'
                        }
                      >
                        {provider.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-900 font-medium">{provider.patients}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-gray-900">{provider.rating}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <Link
                        href={`/providers/${provider.id}`}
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
