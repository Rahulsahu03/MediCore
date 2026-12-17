require('./setup');

const { pool } = require('../src/lib/db');
const { dashboardController } = require('../src/controllers/dashboard');

describe('Dashboard aggregate scoping', () => {
  beforeEach(() => {
    pool.query.mockReset();
  });

  it('returns tenant-level admin totals and calculates the selected local day', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '12' }] })
      .mockResolvedValueOnce({ rows: [{ today_total: '3', upcoming_total: '7' }] })
      .mockResolvedValueOnce({ rows: [{ total: '4' }] })
      .mockResolvedValueOnce({ rows: [{ pending: '125.50' }] });
    const res = { json: jest.fn() };

    await dashboardController.overview({
      user: { id: 'admin-1', tenant_id: 'tenant-1', role: 'hospital_administrator' },
      query: { date: '2026-12-17', timezone: 'Asia/Kolkata' },
      request_id: 'request-1',
    }, res, jest.fn());

    expect(res.json).toHaveBeenCalledWith({
      data: {
        patients: { total: 12 },
        appointments: { today: 3, upcoming: 7 },
        providers: { active: 4 },
        billing: { pending: 125.5 },
      },
      request_id: 'request-1',
    });
    expect(pool.query.mock.calls[1][0]).toContain('AT TIME ZONE $3');
    expect(pool.query.mock.calls[1][1]).toEqual(['tenant-1', '2026-12-17', 'Asia/Kolkata']);
  });

  it('limits clinician patient totals to assigned records with active clinical consent', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '2' }] })
      .mockResolvedValueOnce({ rows: [{ today_total: '1', upcoming_total: '1' }] })
      .mockResolvedValueOnce({ rows: [{ total: '3' }] });
    const res = { json: jest.fn() };

    await dashboardController.overview({
      user: { id: 'doctor-1', tenant_id: 'tenant-1', role: 'doctor' },
      query: { date: '2026-12-17', timezone: 'Asia/Kolkata' },
      request_id: 'request-2',
    }, res, jest.fn());

    expect(pool.query.mock.calls[0][0]).toContain("consent_type = 'clinical_access'");
    expect(pool.query.mock.calls[0][1]).toEqual(['tenant-1', 'doctor-1']);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        patients: { total: 2 },
        appointments: { today: 1, upcoming: 1 },
        providers: { active: 3 },
        billing: null,
      },
    }));
    expect(pool.query).toHaveBeenCalledTimes(3);
  });

  it('does not expose appointment or provider totals to billing-only users', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '8' }] })
      .mockResolvedValueOnce({ rows: [{ pending: '80' }] });
    const res = { json: jest.fn() };

    await dashboardController.overview({
      user: { id: 'billing-1', tenant_id: 'tenant-1', role: 'billing_officer' },
      query: {},
      request_id: 'request-3',
    }, res, jest.fn());

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        patients: { total: 8 },
        appointments: null,
        providers: null,
        billing: { pending: 80 },
      },
    }));
    expect(pool.query).toHaveBeenCalledTimes(2);
  });
});
