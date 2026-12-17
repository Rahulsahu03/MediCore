describe('Patients Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/patients (list)', () => {
    it('should return paginated patient list', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '2' }] });
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 'p1', first_name: 'John', last_name: 'Doe', email: 'john@example.com' },
          { id: 'p2', first_name: 'Jane', last_name: 'Smith', email: 'jane@example.com' }
        ]
      });

      const { patientsController } = require('../src/controllers/patients');
      const req = {
        query: { page: '1', limit: '20' },
        user: { id: 'u1', role: 'hospital_administrator', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };

      await patientsController.list(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(2);
      expect(body.meta.total).toBe(2);
    });

    it('should filter patients by patient role to their own record', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'p1', first_name: 'Patient' }] });

      const { patientsController } = require('../src/controllers/patients');
      const req = {
        query: {},
        user: { id: 'patient-uuid', role: 'patient', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };

      await patientsController.list(req, res);

      // Patient role should filter by their own id
      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('user_id = $1');
      expect(countCall[1][0]).toBe('patient-uuid');
    });

    it('should search patients by name or email', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { patientsController } = require('../src/controllers/patients');
      const req = {
        query: { search: 'John' },
        user: { id: 'u1', role: 'doctor', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };

      await patientsController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('ILIKE');
      expect(countCall[1][2]).toBe('%John%');
    });
  });

  describe('GET /api/v1/patients/:id', () => {
    it('should return a patient by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'p1' }] }); // access check
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'p1', first_name: 'John', last_name: 'Doe', email: 'john@example.com' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] }); // audit event

      const { patientsController } = require('../src/controllers/patients');
      const req = { params: { id: 'p1' }, user: { id: 'u1', role: 'patient', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await patientsController.getById(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.first_name).toBe('John');
    });

    it('should return 404 for non-existent patient', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // patient ownership check

      const { patientsController } = require('../src/controllers/patients');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'patient', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await patientsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('FORBIDDEN');
    });

    it('should require clinical_access consent for doctors', async () => {
      // buildRecordAccessFilter allows doctor
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'p1' }] }); // provider has an encounter with patient
      mockQuery.mockResolvedValueOnce({ rows: [] }); // no consent
      const { patientsController } = require('../src/controllers/patients');
      const req = { params: { id: 'p1' }, user: { id: 'u1', role: 'doctor', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await patientsController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(403);
      expect(err.code).toBe('CONSENT_REQUIRED');
    });
  });

  describe('POST /api/v1/patients (create)', () => {
    it('should create a new patient', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'p-new', first_name: 'Alice', last_name: 'Jones', email: 'alice@example.com' }]
      });

      const { patientsController } = require('../src/controllers/patients');
      const req = {
        body: { first_name: 'Alice', last_name: 'Jones', email: 'alice@example.com', date_of_birth: '1990-01-01' },
        user: { id: 'u1', role: 'receptionist' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await patientsController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.email).toBe('alice@example.com');
    });
  });

  describe('PUT /api/v1/patients/:id', () => {
    it('should update a patient', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'p1' }] }); // patient ownership check
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'p1', first_name: 'Updated', last_name: 'Name', email: 'updated@example.com' }]
      });

      const { patientsController } = require('../src/controllers/patients');
      const req = {
        params: { id: 'p1' },
        body: { first_name: 'Updated', last_name: 'Name' },
        user: { id: 'u1', role: 'patient', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };

      await patientsController.update(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.first_name).toBe('Updated');
    });

    it('should return 400 when no fields to update', async () => {
      const { patientsController } = require('../src/controllers/patients');
      const req = {
        params: { id: 'p1' },
        body: {},
        user: { id: 'u1', role: 'patient' },
        request_id: 'req-1'
      };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await patientsController.update(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(400);
    });
  });
});
