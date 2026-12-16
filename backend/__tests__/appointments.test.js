describe('Appointments Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('POST /api/v1/appointments (create)', () => {
    it('should create an appointment with idempotency', async () => {
      // Idempotency check - no existing
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - no existing
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Advisory lock
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Overlap check - no overlap
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Insert appointment
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'appt-1', patient_id: 'p1', provider_id: 'pr1', status: 'scheduled' }]
      });
      // Audit insert
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          reason: 'General checkup',
          idempotency_key: 'idem-123'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.patient_id).toBe('p1');
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining('pg_advisory_xact_lock'),
        ['pr1']
      );
    });

    it('should return idempotent response for duplicate key', async () => {
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - existing found
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'appt-existing' }]
      });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          idempotency_key: 'idem-duplicate'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(body.message).toContain('idempotent');
    });

    it('should return 409 on appointment overlap', async () => {
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Idempotency check - no existing
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Advisory lock
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // Overlap check - overlap found
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'appt-conflict' }] });
      // ROLLBACK
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30,
          idempotency_key: 'idem-overlap'
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await appointmentsController.create(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('APPOINTMENT_CONFLICT');
    });

    it('should use pg_advisory_xact_lock for concurrency safety', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
      // transaction BEGIN
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'appt-1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = {
        body: {
          patient_id: 'p1',
          provider_id: 'pr1',
          appointment_type: 'consultation',
          scheduled_at: '2026-12-20T10:00:00Z',
          duration_minutes: 30
        },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await appointmentsController.create(req, res);

      const lockCall = mockQuery.mock.calls.find((call) =>
        call[0] && call[0].includes('pg_advisory_xact_lock')
      );
      expect(lockCall).toBeDefined();
    });
  });

  describe('GET /api/v1/appointments (list)', () => {
    it('should return paginated appointments', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '3' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { query: { page: '1', limit: '10' }, user: { id: 'u1', role: 'hospital_administrator' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(3);
      expect(body.meta.total).toBe(3);
    });
  });

  describe('PUT /api/v1/appointments/:id', () => {
    it('should update appointment status', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'a1', status: 'completed' }]
      });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'a1' }, body: { status: 'completed' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.update(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('completed');
    });

    it('should return 404 for non-existent appointment', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'missing' }, body: { status: 'cancelled' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await appointmentsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });

  describe('DELETE /api/v1/appointments/:id (cancel)', () => {
    it('should cancel an appointment', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'a1', status: 'cancelled' }]
      });

      const { appointmentsController } = require('../src/controllers/appointments');
      const req = { params: { id: 'a1' }, user: { id: 'u1', role: 'receptionist' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await appointmentsController.cancel(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('cancelled');
    });
  });
});
