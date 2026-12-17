import { RecordDetails } from '@/components/record-details'

export default async function ProviderDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RecordDetails resource={`providers/${id}`} title="Provider Details" backHref="/providers" fields={['id', 'first_name', 'last_name', 'email', 'specialty', 'department_id', 'license_number', 'phone', 'is_active']} />
}
