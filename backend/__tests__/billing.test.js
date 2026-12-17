describe('Billing Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');

  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('GET /api/v1/billing (list invoices)', () => {
    it('should return paginated invoices', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '2' }] });
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 'inv1', patient_id: 'p1', total_amount: '150.00', status: 'issued' },
          { id: 'inv2', patient_id: 'p2', total_amount: '200.00', status: 'paid' }
        ]
      });

      const { billingController } = require('../src/controllers/billing');
      const req = { query: { page: '1', limit: '20' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await billingController.list(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data).toHaveLength(2);
      expect(body.meta.total).toBe(2);
    });

    it('should filter invoices by patient_id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ count: '1' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { billingController } = require('../src/controllers/billing');
      const req = { query: { patient_id: 'p1' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await billingController.list(req, res);

      const countCall = mockQuery.mock.calls[0];
      expect(countCall[0]).toContain('patient_id = $2');
      expect(countCall[1][1]).toBe('p1');
    });
  });

  describe('GET /api/v1/billing/:id', () => {
    it('should return an invoice by id', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'inv1', total_amount: '150.00', status: 'draft' }] });

      const { billingController } = require('../src/controllers/billing');
      const req = { params: { id: 'inv1' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await billingController.getById(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.total_amount).toBe('150.00');
    });

    it('should return 404 for non-existent invoice', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { billingController } = require('../src/controllers/billing');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await billingController.getById(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/v1/billing (create invoice)', () => {
    it('should create an invoice with line items and calculate total', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // transaction begin
      mockQuery.mockResolvedValueOnce({ rows: [] }); // idempotency check
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'inv-new', total_amount: '350.00' }] }); // insert invoice
      mockQuery.mockResolvedValueOnce({ rows: [] }); // line item 1
      mockQuery.mockResolvedValueOnce({ rows: [] }); // line item 2
      mockQuery.mockResolvedValueOnce({ rows: [] }); // audit event
      mockQuery.mockResolvedValueOnce({ rows: [] }); // transaction commit

      const { billingController } = require('../src/controllers/billing');
      const req = {
        body: {
          patient_id: 'p1',
          encounter_id: 'e1',
          line_items: [
            { description: 'Consultation', amount: 150, quantity: 1 },
            { description: 'Follow-up', amount: 100, quantity: 2 }
          ],
          due_date: '2026-12-30',
          idempotency_key: 'idem-inv-1'
        },
        user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await billingController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.total_amount).toBe('350.00');
    });

    it('should return idempotent response for duplicate key', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] }); // transaction begin
      mockQuery.mockResolvedValueOnce({ rows: [{ id: 'inv-existing' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] }); // transaction commit

      const { billingController } = require('../src/controllers/billing');
      const req = {
        body: { patient_id: 'p1', line_items: [], idempotency_key: 'idem-dup' },
        user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' },
        request_id: 'req-1'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await billingController.create(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(body.message).toContain('idempotent');
    });
  });

  describe('PUT /api/v1/billing/:id/record-payment', () => {
    it('should record payment and mark invoice as paid', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ status: 'issued' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'inv1', status: 'paid' }] })
        .mockResolvedValueOnce({ rows: [] }) // audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const { billingController } = require('../src/controllers/billing');
      const req = { params: { id: 'inv1' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };

      await billingController.recordPayment(req, res);

      const body = res.json.mock.calls[0][0];
      expect(body.data.status).toBe('paid');
    });

    it('should return 404 for non-existent invoice', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // missing invoice
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const { billingController } = require('../src/controllers/billing');
      const req = { params: { id: 'missing' }, user: { id: 'u1', role: 'billing_officer', tenant_id: 't1' }, request_id: 'req-1' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await billingController.recordPayment(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(404);
      expect(err.code).toBe('NOT_FOUND');
    });
  });
});
