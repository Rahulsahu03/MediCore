export const dynamic = 'force-dynamic'

const hopByHopHeaders = [
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]

async function proxyRequest(request: Request) {
  const backendAddress = process.env.BACKEND_API_URL
    || (process.env.VERCEL ? 'https://medicore-api-ytyx.onrender.com' : 'localhost:5000')
  const backendUrl = new URL(/^https?:\/\//i.test(backendAddress) ? backendAddress : `http://${backendAddress}`)
  const incomingUrl = new URL(request.url)
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, backendUrl)
  const headers = new Headers(request.headers)

  for (const header of hopByHopHeaders) headers.delete(header)
  headers.delete('host')

  try {
    const response = await fetch(targetUrl, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
    })
    const responseHeaders = new Headers(response.headers)
    for (const header of hopByHopHeaders) responseHeaders.delete(header)

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    })
  } catch (error) {
    console.error('Backend API proxy request failed.', error)
    return Response.json(
      { error: { code: 'SERVICE_UNAVAILABLE', message: 'Backend API service is unavailable.' } },
      { status: 502 },
    )
  }
}

export const GET = proxyRequest
export const HEAD = proxyRequest
export const POST = proxyRequest
export const PUT = proxyRequest
export const PATCH = proxyRequest
export const DELETE = proxyRequest
export const OPTIONS = proxyRequest
