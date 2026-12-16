describe('Providers Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/providers (list)', () => {
    it('should return paginated providers', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '2' }] });
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 'pr1', first_name: 'Sarah', last_name: 'MD', specialty: 'Cardiology' },
          { id: 'pr2', first_name: 'Mike', last_name: 'MD', specialty: 'Neurology' }
        ]
      });

      const { providersController } = require('../src/controllers/providers');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'hospital_administrator' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await providersController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(2);
      expect(body.meta.total).toBe(2);
    });
  });

  describe('GET /api/v1/providers/:id', () => {
    it('should return a provider by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'pr1', first_name: 'Sarah', last_name: 'MD', specialty: 'Cardiology' }] });

      const { providersController } = require('../src/controllers/providers');
      const req = { params: { id: 'pr1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await providersController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.specialty).toBe('Cardiology');
    });

    it('should return 404 for non-existent provider', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { providersController } = require('../src/controllers/providers');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await providersController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/providers (create)', () => {
    it('should create a new provider', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'pr-new', first_name: 'New', last_name: 'Provider', specialty: 'Pediatrics' }] });

      const { providersController } = require('../src/controllers/providers');
      const req = {
        body: { first_name: 'New', last_name: 'Provider', email: 'new@medicore.com', specialty: 'Pediatrics', license_number: 'LIC-001' },
        user: { id: 'u1', role: 'hospital_administrator' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await providersController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.specialty).toBe('Pediatrics');
    });
  });
});
