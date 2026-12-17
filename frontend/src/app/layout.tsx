import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { RoleNavigation } from '@/components/role-navigation'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'MediCore | Hospital Management Platform',
  description: 'Comprehensive hospital management system for patient care, appointments, billing, and analytics.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="h-full">
      <body className={inter.className}><RoleNavigation>{children}</RoleNavigation></body>
    </html>
  )
}
