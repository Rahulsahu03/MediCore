const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const consentsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let filters = [];
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.consent_type) { filters.push(`consent_type = $${paramIndex++}`); params.push(req.query.consent_type); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query(`SELECT COUNT(*) FROM consents ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, consent_type, granted, scope, expires_at, created_at, updated_at
       FROM consents ${where}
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
    const result = await pool.query('SELECT * FROM consents WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      const err = new Error('Consent not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { patient_id, consent_type, granted, scope, expires_at } = req.body;
    const result = await pool.query(
      `INSERT INTO consents (patient_id, consent_type, granted, scope, expires_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [patient_id, consent_type, granted, scope, expires_at, user.id]
    );
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_CONSENT',
      resource_type: 'consent',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { granted, scope, expires_at } = req.body;
    const result = await pool.query(
      `UPDATE consents SET granted = $2, scope = $3, expires_at = $4, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id, granted, scope, expires_at]
    );
    if (result.rows.length === 0) {
      const err = new Error('Consent not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: req.user.id,
      action: 'UPDATE_CONSENT',
      resource_type: 'consent',
      resource_id: id,
      metadata: { request_id: req.request_id }
    });
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = consentsController;
module.exports.consentsController = consentsController;
