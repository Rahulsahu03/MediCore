const { pool } = require('../middleware/auth');
const { transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');

const billingController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [req.user.tenant_id];
    let paramIndex = 2;
    let filters = [];
    filters.push(`tenant_id = $1`);
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.status) { filters.push(`status = $${paramIndex++}`); params.push(req.query.status); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query(`SELECT COUNT(*) FROM invoices ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, encounter_id, total_amount, status, due_date,
              idempotency_key, created_at, updated_at
       FROM invoices ${where}
       ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );
    res.json({
      data: result.rows,
      meta: { total, page, limit, total_pages: Math.ceil(total / limit) },
      request_id: req.request_id
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const result = await pool.query('SELECT * FROM invoices WHERE id = $1 AND tenant_id = $2', [req.params.id, req.user.tenant_id]);
    if (result.rows.length === 0) {
      const err = new Error('Invoice not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { patient_id, encounter_id, line_items, due_date, idempotency_key } = req.body;
    const total = line_items.reduce((sum, item) => sum + parseFloat(item.amount) * parseInt(item.quantity), 0);
    const outcome = await transaction(async (client) => {
      if (idempotency_key) {
        const existing = await client.query(
          'SELECT id FROM invoices WHERE idempotency_key = $1 AND tenant_id = $2 LIMIT 1',
          [idempotency_key, user.tenant_id]
        );
        if (existing.rows.length > 0) return { duplicate: true, invoice: existing.rows[0] };
      }

      const invoiceResult = await client.query(
        `INSERT INTO invoices (tenant_id, patient_id, encounter_id, total_amount, status, due_date,
                               idempotency_key, created_by)
         SELECT $1, patient.id, encounter.id, $4, 'draft', $5, $6, $7
         FROM patients patient
         LEFT JOIN encounters encounter
           ON encounter.id = $3 AND encounter.tenant_id = $1 AND encounter.patient_id = patient.id
         WHERE patient.id = $2 AND patient.tenant_id = $1
           AND ($3::uuid IS NULL OR encounter.id IS NOT NULL)
         RETURNING *`,
        [user.tenant_id, patient_id, encounter_id || null, total, due_date || null, idempotency_key || null, user.id]
      );
      if (!invoiceResult.rows.length) {
        const err = new Error('Patient or encounter was not found in your hospital.');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }

      const invoice = invoiceResult.rows[0];
      for (const item of line_items) {
        await client.query(
          `INSERT INTO invoice_line_items (invoice_id, description, amount, quantity)
           VALUES ($1, $2, $3, $4)`,
          [invoice.id, item.description, item.amount, item.quantity]
        );
      }

      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'CREATE_INVOICE', 'invoice', $3, $4)`,
        [user.tenant_id, user.id, invoice.id, JSON.stringify({ request_id: req.request_id, idempotency_key })]
      );

      return { duplicate: false, invoice };
    });

    if (outcome.duplicate) {
      return res.status(200).json({ data: outcome.invoice, message: 'Duplicate request - idempotent', request_id: req.request_id });
    }

    res.status(201).json({ data: outcome.invoice, request_id: req.request_id });
  }),

  issue: asyncHandler(async (req, res) => {
    const invoice = await transaction(async (client) => {
      const current = await client.query(
        'SELECT status FROM invoices WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
        [req.params.id, req.user.tenant_id]
      );
      if (!current.rows.length) {
        const err = new Error('Invoice not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (current.rows[0].status !== 'draft') {
        const err = new Error('Only draft invoices can be issued.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE invoices SET status = 'issued', updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2 RETURNING *`,
        [req.params.id, req.user.tenant_id]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'ISSUE_INVOICE', 'invoice', $3, $4)`,
        [req.user.tenant_id, req.user.id, req.params.id, JSON.stringify({ request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: invoice, request_id: req.request_id });
  }),

  recordPayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const invoice = await transaction(async (client) => {
      const current = await client.query(
        'SELECT status FROM invoices WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
        [id, req.user.tenant_id]
      );
      if (!current.rows.length) {
        const err = new Error('Invoice not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (!['issued', 'overdue'].includes(current.rows[0].status)) {
        const err = new Error('Only issued or overdue invoices can be paid.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE invoices SET status = 'paid', updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2 RETURNING *`,
        [id, req.user.tenant_id]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'RECORD_PAYMENT', 'invoice', $3, $4)`,
        [req.user.tenant_id, req.user.id, id, JSON.stringify({ request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: invoice, request_id: req.request_id });
  })
};

module.exports = billingController;
module.exports.billingController = billingController;
