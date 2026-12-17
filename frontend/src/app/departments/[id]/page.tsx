import { RecordDetails } from '@/components/record-details'

export default async function DepartmentDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RecordDetails resource={`departments/${id}`} title="Department Details" backHref="/departments" fields={['id', 'name', 'description', 'head_provider_id', 'created_at']} />
}
