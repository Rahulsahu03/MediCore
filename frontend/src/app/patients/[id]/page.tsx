import { RecordDetails } from '@/components/record-details'

export default async function PatientDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RecordDetails resource={`patients/${id}`} title="Patient Details" backHref="/patients" fields={['id', 'first_name', 'last_name', 'email', 'phone', 'date_of_birth', 'gender', 'address']} />
}
