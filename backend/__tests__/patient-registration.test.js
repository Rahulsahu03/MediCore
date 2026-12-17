require('./setup');

const { mockQuery } = require('./setup');

describe('Patient registration', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('creates a linked patient profile and session atomically', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // existing user
      .mockResolvedValueOnce({ rows: [] }) // existing patient
      .mockResolvedValueOnce({
        rows: [{
          id: 'user-1',
          tenant_id: 'tenant-1',
          email: 'patient@example.test',
          role: 'patient',
          first_name: 'Pat',
          last_name: 'Ient'
        }]
      })
      .mockResolvedValueOnce({ rows: [] }) // patient profile
      .mockResolvedValueOnce({ rows: [] }) // refresh token
      .mockResolvedValueOnce({ rows: [] }) // audit
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const { authController } = require('../src/controllers/auth');
    const req = {
      body: {
        email: 'patient@example.test',
        password: 'secure-password',
        first_name: 'Pat',
        last_name: 'Ient',
        date_of_birth: '1990-04-15',
        phone: '555-0100'
      },
      request_id: 'request-1'
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await authController.register(req, res);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(mockQuery.mock.calls.some(([sql]) => sql.includes('INSERT INTO patients (tenant_id, user_id'))).toBe(true);
    expect(res.json.mock.calls[0][0].data.accessToken).toBeTruthy();
  });

  it('prevents a public account from claiming an existing patient profile by email', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }) // user lookup
      .mockResolvedValueOnce({ rows: [{ id: 'existing-patient' }] }) // patient lookup
      .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

    const { authController } = require('../src/controllers/auth');
    const req = {
      body: {
        email: 'known@example.test',
        password: 'secure-password',
        first_name: 'Pat',
        last_name: 'Ient',
        date_of_birth: '1990-04-15'
      },
      request_id: 'request-2'
    };
    const next = jest.fn();

    await authController.register(req, {}, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 409, code: 'EMAIL_EXISTS' }));
  });
});
