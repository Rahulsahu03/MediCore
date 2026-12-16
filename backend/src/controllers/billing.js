const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const billingController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let filters = [];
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
    const result = await pool.query('SELECT * FROM invoices WHERE id = $1', [req.params.id]);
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

    // Idempotency check
    if (idempotency_key) {
      const existing = await pool.query('SELECT id FROM invoices WHERE idempotency_key = $1 LIMIT 1', [idempotency_key]);
      if (existing.rows.length > 0) {
        return res.status(200).json({ data: existing.rows[0], message: 'Duplicate request - idempotent', request_id: req.request_id });
      }
    }

    const total = line_items.reduce((sum, item) => sum + parseFloat(item.amount) * parseInt(item.quantity), 0);

    const result = await pool.query(
      `INSERT INTO invoices (patient_id, encounter_id, total_amount, status, due_date,
                             idempotency_key, created_by)
       VALUES ($1, $2, $3, 'draft', $4, $5, $6)
       RETURNING *`,
      [patient_id, encounter_id, total, due_date, idempotency_key || null, user.id]
    );

    // Insert line items
    for (const item of line_items) {
      await pool.query(
        `INSERT INTO invoice_line_items (invoice_id, description, amount, quantity)
         VALUES ($1, $2, $3, $4)`,
        [result.rows[0].id, item.description, item.amount, item.quantity]
      );
    }

    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_INVOICE',
      resource_type: 'invoice',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id, idempotency_key }
    });

    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  recordPayment: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await pool.query(
      `UPDATE invoices SET status = 'paid', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Invoice not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: req.user.id,
      action: 'RECORD_PAYMENT',
      resource_type: 'invoice',
      resource_id: id,
      metadata: { request_id: req.request_id }
    });
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = billingController;
module.exports.billingController = billingController;
