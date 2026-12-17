export const dynamic = 'force-dynamic'

export async function GET() {
  const serviceUrl = process.env.ANALYTICS_SERVICE_URL
  if (!serviceUrl) {
    return Response.json({ detail: 'Analytics service binding is unavailable.' }, { status: 503 })
  }

  try {
    const response = await fetch(new URL('/analytics/overview', serviceUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    return new Response(response.body, {
      status: response.status,
      headers: {
        'content-type': response.headers.get('content-type') || 'application/json',
      },
    })
  } catch (error) {
    console.error('Analytics service request failed.', error)
    return Response.json({ detail: 'Analytics service is unavailable.' }, { status: 502 })
  }
}
