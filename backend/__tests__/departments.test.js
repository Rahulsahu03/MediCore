describe('Departments Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/departments (list)', () => {
    it('should return paginated departments', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 'd1', name: 'Cardiology', description: 'Heart department' },
          { id: 'd2', name: 'Neurology', description: 'Brain department' }
        ]
      });
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '2' }] });

      const { departmentsController } = require('../src/controllers/departments');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'hospital_administrator' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await departmentsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(2);
      expect(body.meta.total).toBe(2);
    });
  });

  describe('GET /api/v1/departments/:id', () => {
    it('should return a department by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'd1', name: 'Cardiology' }] });

      const { departmentsController } = require('../src/controllers/departments');
      const req = { params: { id: 'd1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await departmentsController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.name).toBe('Cardiology');
    });

    it('should return 404 for non-existent department', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { departmentsController } = require('../src/controllers/departments');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await departmentsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/departments (create)', () => {
    it('should create a new department', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'd-new', name: 'Oncology' }] });

      const { departmentsController } = require('../src/controllers/departments');
      const req = {
        body: { name: 'Oncology', description: 'Cancer treatment' },
        user: { id: 'u1', role: 'hospital_administrator' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await departmentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.name).toBe('Oncology');
    });
  });
});
