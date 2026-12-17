function userRateLimit({ limit = 20, windowMs = 60_000 } = {}) {
  const windows = new Map()

  return (req, res, next) => {
    const now = Date.now()
    const key = `${req.user.tenant_id || 'no-tenant'}:${req.user.id}`
    let window = windows.get(key)
    if (!window || now - window.started_at >= windowMs) {
      window = { started_at: now, count: 0 }
      windows.set(key, window)
    }

    if (window.count >= limit) {
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many assistant requests. Please try again later.',
          request_id: req.request_id,
        },
      })
    }
    window.count += 1
    next()
  }
}

module.exports = { userRateLimit }
