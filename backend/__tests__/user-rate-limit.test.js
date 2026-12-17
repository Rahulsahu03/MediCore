const { userRateLimit } = require('../src/middleware/user-rate-limit');

describe('userRateLimit', () => {
  it('limits requests per tenant and authenticated user', () => {
    const middleware = userRateLimit({ limit: 1, windowMs: 60_000 });
    const req = { user: { id: 'user-1', tenant_id: 'tenant-1' }, request_id: 'req-1' };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    const next = jest.fn();

    middleware(req, res, next);
    middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      error: expect.objectContaining({ code: 'RATE_LIMITED' }),
    }));
  });
});
