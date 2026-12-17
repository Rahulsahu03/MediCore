module.exports = {
  reactStrictMode: true,
  agentRules: false,
  async rewrites() {
    if (process.env.VERCEL) return []

    const serviceUrl = (hostport, fallback) => {
      const address = hostport || fallback
      return `${/^https?:\/\//i.test(address) ? '' : 'http://'}${address}`.replace(/\/$/, '')
    }
    const backendUrl = serviceUrl(process.env.BACKEND_INTERNAL_HOSTPORT, 'localhost:5000')
    const analyticsUrl = serviceUrl(process.env.ANALYTICS_INTERNAL_HOSTPORT, 'localhost:8000')
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
      {
        source: '/analytics/:path*',
        destination: `${analyticsUrl}/analytics/:path*`,
      },
    ]
  },
}
