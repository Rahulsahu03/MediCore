describe('Diagnoses Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/diagnoses (list)', () => {
    it('should return paginated diagnoses', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'dx1', code: 'J02.9', description: 'Pharyngitis' }] });

      const { diagnosesController } = require('../src/controllers/diagnoses');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await diagnosesController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter diagnoses by encounter_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { diagnosesController } = require('../src/controllers/diagnoses');
      const req = { query: { encounter_id: 'e1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await diagnosesController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('encounter_id = $1');
      expect(countCall[1][0]).toBe('e1');
    });
  });

  describe('GET /api/v1/diagnoses/:id', () => {
    it('should return a diagnosis by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'dx1', code: 'J02.9', code_system: 'ICD-10' }] });

      const { diagnosesController } = require('../src/controllers/diagnoses');
      const req = { params: { id: 'dx1' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await diagnosesController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.code).toBe('J02.9');
    });

    it('should return 404 for non-existent diagnosis', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { diagnosesController } = require('../src/controllers/diagnoses');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'doctor' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await diagnosesController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/diagnoses (create)', () => {
    it('should create a new diagnosis', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'dx-new', code: 'E11.9', description: 'Type 2 diabetes', is_primary: true }] });

      const { diagnosesController } = require('../src/controllers/diagnoses');
      const req = {
        body: { encounter_id: 'e1', patient_id: 'p1', code: 'E11.9', code_system: 'ICD-10', description: 'Type 2 diabetes mellitus', is_primary: true },
        user: { id: 'u1', role: 'doctor' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await diagnosesController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.code).toBe('E11.9');
      expect(body.data.is_primary).toBe(true);
    });
  });
});
