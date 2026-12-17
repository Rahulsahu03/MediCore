describe('Lab Results Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/lab-results (list)', () => {
    it('should return paginated lab results', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lr1', result_value: 'Normal', is_abnormal: false }] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labResultsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter lab results by lab_order_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { query: { lab_order_id: 'lo1' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labResultsController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('lr.lab_order_id = $3');
      expect(countCall[1]).toEqual(['t1', 'u1', 'lo1']);
    });
  });

  describe('GET /api/v1/lab-results/:id', () => {
    it('should return a lab result by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lr1', result_value: '120 mg/dL', is_abnormal: true }] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { params: { id: 'lr1' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labResultsController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.result_value).toBe('120 mg/dL');
    });

    it('should return 404 for non-existent lab result', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await labResultsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/lab-results (create)', () => {
    it('should create a new lab result linked to a lab order', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 'lo1', patient_id: 'p1', status: 'collected' }] })
        .mockResolvedValueOnce({ rows: [] }) // no prior result
        .mockResolvedValueOnce({ rows: [{ id: 'lr-new', lab_order_id: 'lo1', patient_id: 'p1', result_value: 'Negative' }] })
        .mockResolvedValueOnce({ rows: [] }) // complete order
        .mockResolvedValueOnce({ rows: [] }) // audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = {
        body: { lab_order_id: 'lo1', result_value: 'Negative', unit: 'mg/dL', is_abnormal: false },
        user: { id: 'u1', role: 'laboratory_technician', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await labResultsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.lab_order_id).toBe('lo1');
      expect(body.data.result_value).toBe('Negative');
    });

    it('should return 404 if lab order not found', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // missing order
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = {
        body: { lab_order_id: 'missing', result_value: 'Test' },
        user: { id: 'u1', role: 'laboratory_technician', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await labResultsController.create(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('PUT /api/v1/lab-results/:id', () => {
    it('should update lab result', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lr1', is_abnormal: true }] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { params: { id: 'lr1' }, body: { is_abnormal: true, verified_by_provider_id: 'pr1' }, user: { id: 'u1', role: 'hospital_administrator', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labResultsController.update(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.is_abnormal).toBe(true);
    });

    it('should return 404 for non-existent lab result', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { labResultsController } = require('../src/controllers/lab-results');
      const req = { params: { id: 'missing' }, body: { is_abnormal: false }, user: { id: 'u1', role: 'hospital_administrator', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await labResultsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });
});
