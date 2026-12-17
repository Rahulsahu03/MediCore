import { RecordDetails } from '@/components/record-details'

export default async function AppointmentDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RecordDetails resource={`appointments/${id}`} title="Appointment Details" backHref="/appointments" fields={['id', 'patient_id', 'provider_id', 'appointment_type', 'scheduled_at', 'duration_minutes', 'status', 'reason']} />
}
