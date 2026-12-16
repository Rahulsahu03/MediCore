describe('Consents Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/consents (list)', () => {
    it('should return paginated consents', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'c1', patient_id: 'p1', consent_type: 'clinical_access', granted: true }] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'hospital_administrator' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await consentsController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(1);
      expect(body.meta.total).toBe(1);
    });

    it('should filter consents by patient_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { query: { patient_id: 'p1' }, user: { id: 'u1', role: 'hospital_administrator' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await consentsController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('patient_id = $1');
      expect(countCall[1][0]).toBe('p1');
    });
  });

  describe('GET /api/v1/consents/:id', () => {
    it('should return a consent by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'c1', consent_type: 'clinical_access', granted: true }] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { params: { id: 'c1' }, user: { id: 'u1', role: 'patient' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await consentsController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.granted).toBe(true);
    });

    it('should return 404 for non-existent consent', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'patient' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await consentsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/consents (create)', () => {
    it('should create a new consent', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'c-new', patient_id: 'p1', consent_type: 'clinical_access', granted: true }] });

      const { consentsController } = require('../src/controllers/consents');
      const req = {
        body: { patient_id: 'p1', consent_type: 'clinical_access', granted: true, scope: 'full access' },
        user: { id: 'u1', role: 'patient' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await consentsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.consent_type).toBe('clinical_access');
    });
  });

  describe('PUT /api/v1/consents/:id', () => {
    it('should update consent granted status', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'c1', granted: false }] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { params: { id: 'c1' }, body: { granted: false, scope: 'limited' }, user: { id: 'u1', role: 'patient' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await consentsController.update(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.granted).toBe(false);
    });

    it('should return 404 for non-existent consent', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { consentsController } = require('../src/controllers/consents');
      const req = { params: { id: 'missing' }, body: { granted: true }, user: { id: 'u1', role: 'patient' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await consentsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
    });
  });
});
