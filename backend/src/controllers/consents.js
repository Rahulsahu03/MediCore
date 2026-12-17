const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const consentsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'c', { requireConsent: false });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.patient_id) { filters.push(`c.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.consent_type) { filters.push(`c.consent_type = $${paramIndex++}`); params.push(req.query.consent_type); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM consents c ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, consent_type, granted, scope, expires_at, created_at, updated_at
       FROM consents c ${where}
       ORDER BY c.created_at DESC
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
    const scope = buildRecordScope(req, 'c', { requireConsent: false });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT c.* FROM consents c WHERE c.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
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
      `INSERT INTO consents (tenant_id, patient_id, consent_type, granted, scope, expires_at, created_by)
       SELECT patient.tenant_id, patient.id, $2, $3, $4, $5, $6
       FROM patients patient
       WHERE patient.id = $1 AND patient.user_id = $6 AND patient.tenant_id = $7
       RETURNING *`,
      [patient_id, consent_type, granted, scope, expires_at, user.id, user.tenant_id]
    );
    if (!result.rows.length) {
      const err = new Error('You can only manage consent for your own patient record.');
      err.statusCode = 403;
      err.code = 'FORBIDDEN';
      throw err;
    }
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
      `UPDATE consents consent SET granted = $2, scope = $3, expires_at = $4, updated_at = NOW()
       WHERE consent.id = $1 AND consent.tenant_id = $5
         AND consent.patient_id IN (
           SELECT patient.id FROM patients patient
           WHERE patient.user_id = $6 AND patient.tenant_id = $5
         )
       RETURNING consent.*`,
      [id, granted, scope, expires_at, req.user.tenant_id, req.user.id]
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
