module.exports = {
  reactStrictMode: true,
  agentRules: false,
  async rewrites() {
    const backendUrl = (process.env.BACKEND_INTERNAL_URL || 'http://localhost:5000').replace(/\/$/, '')
    const analyticsUrl = (process.env.ANALYTICS_INTERNAL_URL || 'http://localhost:8000').replace(/\/$/, '')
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
