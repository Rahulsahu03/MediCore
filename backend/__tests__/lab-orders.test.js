describe('Lab Orders Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/lab-orders (list)', () => {
    it('should return paginated lab orders', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lo1', test_name: 'CBC', status: 'ordered' }] });

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'laboratory_technician' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labOrdersController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter lab orders by status', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '2' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { query: { status: 'completed' }, user: { id: 'u1', role: 'laboratory_technician' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labOrdersController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('status = $1');
      expect(countCall[1][0]).toBe('completed');
    });
  });

  describe('GET /api/v1/lab-orders/:id', () => {
    it('should return a lab order by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lo1', test_name: 'CBC', test_code: 'CBC-001' }] });

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { params: { id: 'lo1' }, user: { id: 'u1', role: 'laboratory_technician' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labOrdersController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.test_name).toBe('CBC');
    });

    it('should return 404 for non-existent lab order', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'laboratory_technician' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await labOrdersController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/lab-orders (create)', () => {
    it('should create a new lab order', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lo-new', test_name: 'Lipid Panel', priority: 'routine' }] });

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = {
        body: { patient_id: 'p1', encounter_id: 'e1', test_name: 'Lipid Panel', test_code: 'LIPID-001', priority: 'urgent' },
        user: { id: 'u1', role: 'doctor' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await labOrdersController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.test_name).toBe('Lipid Panel');
    });
  });

  describe('PUT /api/v1/lab-orders/:id', () => {
    it('should update lab order status', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [{ status: 'ordered' }] }); // lock current status
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'lo1', status: 'collected' }] }); // update
      mockQuery.mockResolvedValueOnce({ rows: [] }); // audit
      mockQuery.mockResolvedValueOnce({ rows: [] }); // commit

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { params: { id: 'lo1' }, body: { status: 'collected' }, user: { id: 'u1', role: 'laboratory_technician', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await labOrdersController.update(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('collected');
    });

    it('should return 404 for non-existent lab order', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // begin
      mockQuery.mockResolvedValueOnce({ rows: [] });
      mockQuery.mockResolvedValueOnce({ rows: [] }); // rollback

      const { labOrdersController } = require('../src/controllers/lab-orders');
      const req = { params: { id: 'missing' }, body: { status: 'cancelled' }, user: { id: 'u1', role: 'laboratory_technician', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await labOrdersController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });
});
