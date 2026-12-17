describe('Prescriptions Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/prescriptions (list)', () => {
    it('should return paginated prescriptions', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'rx1', medication_name: 'Lisinopril', status: 'active' }] });

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await prescriptionsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter prescriptions by patient_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { query: { patient_id: 'p1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await prescriptionsController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('patient_id = $1');
      expect(countCall[1][0]).toBe('p1');
    });
  });

  describe('GET /api/v1/prescriptions/:id', () => {
    it('should return a prescription by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'rx1', medication_name: 'Lisinopril', dosage: '10mg' }] });

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { params: { id: 'rx1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await prescriptionsController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.medication_name).toBe('Lisinopril');
    });

    it('should return 404 for non-existent prescription', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await prescriptionsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/prescriptions (create)', () => {
    it('should create a new prescription', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'rx-new', medication_name: 'Amoxicillin', quantity: 30 }] });

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = {
        body: {
          patient_id: 'p1', encounter_id: 'e1', medication_name: 'Amoxicillin',
          dosage: '500mg', frequency: '2x daily', quantity: 30, start_date: '2026-12-16'
        },
        user: { id: 'u1', role: 'doctor' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await prescriptionsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.medication_name).toBe('Amoxicillin');
      expect(body.data.quantity).toBe(30);
    });
  });

  describe('PUT /api/v1/prescriptions/:id', () => {
    it('should update prescription status', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ status: 'active' }] }) // lock current status
        .mockResolvedValueOnce({ rows: [{ id: 'rx1', status: 'completed' }] }) // update
        .mockResolvedValueOnce({ rows: [] }) // audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { params: { id: 'rx1' }, body: { status: 'completed' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await prescriptionsController.update(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('completed');
    });

    it('should return 404 for non-existent prescription', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // missing record
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const { prescriptionsController } = require('../src/controllers/prescriptions');
      const req = { params: { id: 'missing' }, body: { status: 'cancelled' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await prescriptionsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });
});
