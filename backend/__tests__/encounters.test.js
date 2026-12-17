describe('Encounters Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/encounters (list)', () => {
    it('should return paginated encounters', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'e1', encounter_type: 'consultation', status: 'scheduled' }] });

      const { encountersController } = require('../src/controllers/encounters');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await encountersController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter encounters by patient_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { encountersController } = require('../src/controllers/encounters');
      const req = { query: { patient_id: 'p1' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await encountersController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('e.patient_id = $3');
      expect(countCall[1]).toEqual(['t1', 'u1', 'p1']);
    });
  });

  describe('GET /api/v1/encounters/:id', () => {
    it('should return an encounter by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'e1', encounter_type: 'consultation' }] });

      const { encountersController } = require('../src/controllers/encounters');
      const req = { params: { id: 'e1' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await encountersController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.encounter_type).toBe('consultation');
    });

    it('should return 404 for non-existent encounter', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { encountersController } = require('../src/controllers/encounters');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await encountersController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/encounters (create)', () => {
    it('should create a new encounter', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'e-new', patient_id: 'p1', status: 'scheduled' }] });

      const { encountersController } = require('../src/controllers/encounters');
      const req = {
        body: { patient_id: 'p1', provider_id: 'pr1', encounter_type: 'consultation', scheduled_at: '2026-12-20T10:00:00Z', reason: 'Follow-up' },
        user: { id: 'u1', role: 'doctor', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await encountersController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.patient_id).toBe('p1');
    });
  });

  describe('PUT /api/v1/encounters/:id', () => {
    it('should update encounter status', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ status: 'scheduled' }] }) // current status
        .mockResolvedValueOnce({ rows: [{ id: 'e1', status: 'arrived' }] }) // update
        .mockResolvedValueOnce({ rows: [] }) // audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const { encountersController } = require('../src/controllers/encounters');
      const req = { params: { id: 'e1' }, body: { status: 'arrived' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await encountersController.update(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('arrived');
    });

    it('should return 404 for non-existent encounter', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // missing record
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const { encountersController } = require('../src/controllers/encounters');
      const req = { params: { id: 'missing' }, body: { status: 'cancelled' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await encountersController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });
});
