const { pool, transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const labResultsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'lr', { labOrderColumn: 'lab_order_id', requireConsent: true });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.lab_order_id) { filters.push(`lr.lab_order_id = $${paramIndex++}`); params.push(req.query.lab_order_id); }
    if (req.query.patient_id) { filters.push(`lr.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM lab_results lr ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, lab_order_id, patient_id, result_value, unit, reference_range,
              is_abnormal, resulted_at, verified_by_provider_id, created_at
       FROM lab_results lr ${where}
       ORDER BY lr.resulted_at DESC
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
    const scope = buildRecordScope(req, 'lr', { labOrderColumn: 'lab_order_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT lr.* FROM lab_results lr WHERE lr.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Lab result not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { lab_order_id, result_value, unit, reference_range, is_abnormal, resulted_at, verified_by_provider_id } = req.body;
    const result = await transaction(async (client) => {
      const orderResult = await client.query(
        `SELECT id, patient_id, status FROM lab_orders
         WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
        [lab_order_id, user.tenant_id]
      );
      if (!orderResult.rows.length) {
        const err = new Error('Lab order not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (!['collected', 'in_progress'].includes(orderResult.rows[0].status)) {
        const err = new Error('Lab order must be collected or in progress before a result can be recorded.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const existing = await client.query(
        'SELECT id FROM lab_results WHERE lab_order_id = $1 AND tenant_id = $2 LIMIT 1',
        [lab_order_id, user.tenant_id]
      );
      if (existing.rows.length) {
        const err = new Error('A result has already been recorded for this lab order.');
        err.statusCode = 409;
        err.code = 'DUPLICATE_LAB_RESULT';
        throw err;
      }

      const inserted = await client.query(
        `INSERT INTO lab_results (tenant_id, lab_order_id, patient_id, result_value, unit, reference_range,
                                  is_abnormal, resulted_at, verified_by_provider_id, created_by)
         SELECT order_row.tenant_id, order_row.id, order_row.patient_id, $2, $3, $4, $5, $6, provider.id, $8
         FROM lab_orders order_row
         LEFT JOIN providers provider
           ON provider.id = $7 AND provider.tenant_id = order_row.tenant_id
         WHERE order_row.id = $1 AND order_row.tenant_id = $9
           AND ($7::uuid IS NULL OR provider.id IS NOT NULL)
         RETURNING *`,
        [
          lab_order_id, result_value, unit || null, reference_range || null,
          is_abnormal !== undefined ? is_abnormal : false, resulted_at,
          verified_by_provider_id || null, user.id, user.tenant_id
        ]
      );
      if (!inserted.rows.length) {
        const err = new Error('Verified provider was not found in your hospital.');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      await client.query(
        `UPDATE lab_orders SET status = 'completed', updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2`,
        [lab_order_id, user.tenant_id]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'CREATE_LAB_RESULT', 'lab_result', $3, $4)`,
        [user.tenant_id, user.id, inserted.rows[0].id, JSON.stringify({ request_id: req.request_id })]
      );
      return inserted.rows[0];
    });
    res.status(201).json({ data: result, request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { is_abnormal, verified_by_provider_id } = req.body;
    const scope = buildRecordScope(req, 'lr', { labOrderColumn: 'lab_order_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const abnormalIndex = idIndex + 1;
    const providerIndex = abnormalIndex + 1;
    const result = await pool.query(
      `UPDATE lab_results lr SET is_abnormal = $${abnormalIndex},
         verified_by_provider_id = $${providerIndex}, updated_at = NOW()
       WHERE lr.id = $${idIndex} AND ${scope.where}
         AND ($${providerIndex}::uuid IS NULL OR EXISTS (
           SELECT 1 FROM providers provider
           WHERE provider.id = $${providerIndex} AND provider.tenant_id = $1
         ))
       RETURNING lr.*`,
      [...scope.params, id, is_abnormal, verified_by_provider_id || null]
    );
    if (result.rows.length === 0) {
      const err = new Error('Lab result not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: req.user.id,
      action: 'UPDATE_LAB_RESULT',
      resource_type: 'lab_result',
      resource_id: id,
      metadata: { request_id: req.request_id }
    });
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = labResultsController;
module.exports.labResultsController = labResultsController;
