'use client'

import { useState, useEffect } from 'react'
import {
  LayoutDashboard,
  Users,
  Calendar,
  Stethoscope,
  FileText,
  CreditCard,
  BarChart3,
  Shield,
  Clock,
  Plus,
  UserPlus,
  Activity
} from 'lucide-react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'

export const navItems = [
  { name: 'Dashboard', icon: LayoutDashboard, href: '/' },
  { name: 'Patients', icon: Users, href: '/patients' },
  { name: 'Appointments', icon: Calendar, href: '/appointments' },
  { name: 'Providers', icon: Stethoscope, href: '/providers' },
  { name: 'Departments', icon: FileText, href: '/departments' },
  { name: 'Billing', icon: CreditCard, href: '/billing' },
]

const statCards = [
  { title: 'Total Patients', value: '1,240', icon: Users, change: '+12%', trend: 'up' },
  { title: 'Today Appointments', value: '48', icon: Calendar, change: '+5%', trend: 'up' },
  { title: 'Active Providers', value: '32', icon: Stethoscope, change: '+2%', trend: 'up' },
  { title: 'Pending Billing', value: '$42,500', icon: CreditCard, change: '-3%', trend: 'down' },
]

export default function Dashboard() {
  const { toast } = useToast()
  const [activeSection, setActiveSection] = useState<string>('Dashboard')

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
              <button className="flex items-center gap-2 hover:text-primary-600 transition">
                <Activity className="w-5 h-5" />
                <span>Dr. Sarah Chen</span>
              </button>
              <button className="px-4 py-2 bg-primary-600 text-white rounded-md text-sm font-medium hover:bg-primary-700 transition">
                Logout
              </button>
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
              Welcome back, Dr. Chen. Here's what's happening today.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" size="sm" className="flex items-center gap-2">
              <Clock className="w-4 h-4" /> Today's Schedule
            </Button>
            <Button size="sm" className="flex items-center gap-2">
              <Plus className="w-4 h-4" /> New Appointment
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {statCards.map((stat) => (
            <Card key={stat.title} className="bg-white border border-gray-200">
              <CardHeader className="flex flex-row items-center justify-between p-4">
                <CardTitle className="text-sm font-medium text-gray-500">{stat.title}</CardTitle>
                <div className={`p-2 rounded-md bg-${stat.trend === 'up' ? 'green' : 'red'}-100 text-${stat.trend === 'up' ? 'green' : 'red'}-600`}>
                  <stat.icon className="w-5 h-5" />
                </div>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-bold text-gray-900">{stat.value}</span>
                </div>
                <div className={`flex items-center gap-1 mt-2 text-xs font-medium ${stat.trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>
                  <span className="flex items-center gap-0.5">{stat.trend === 'up' ? '↑' : '↓'}{stat.change}</span>
                  <span className="text-gray-500">vs last week</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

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
                  {[...navItems].slice(1).map((item) => (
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
                <CardTitle className="text-sm font-semibold text-gray-900">Today's Appointments</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="space-y-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 border border-gray-100">
                      <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 text-sm font-medium">
                        {9 + i}:00 AM
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">Patient Consultation</p>
                        <p className="text-xs text-gray-500">John Doe • General Checkup</p>
                      </div>
                      <Badge variant="outline" className="text-xs">Scheduled</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border border-gray-200">
              <CardHeader className="p-4 pb-3">
                <CardTitle className="text-sm font-semibold text-gray-900">Quick Stats</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-gray-500">Emergency Cases</p>
                    <p className="text-xl font-bold text-gray-900">2</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Discharged Today</p>
                    <p className="text-xl font-bold text-gray-900">12</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
