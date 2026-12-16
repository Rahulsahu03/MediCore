const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const labResultsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let filters = [];
    if (req.query.lab_order_id) { filters.push(`lab_order_id = $${paramIndex++}`); params.push(req.query.lab_order_id); }
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query(`SELECT COUNT(*) FROM lab_results ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, lab_order_id, patient_id, result_value, unit, reference_range,
              is_abnormal, resulted_at, verified_by_provider_id, created_at
       FROM lab_results ${where}
       ORDER BY resulted_at DESC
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
    const result = await pool.query('SELECT * FROM lab_results WHERE id = $1', [req.params.id]);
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
    const result = await pool.query(
      `INSERT INTO lab_results (lab_order_id, patient_id, result_value, unit, reference_range,
                               is_abnormal, resulted_at, verified_by_provider_id, created_by)
       SELECT $1, lo.patient_id, $2, $3, $4, $5, $6, $7, $8
       FROM lab_orders lo WHERE lo.id = $1
       RETURNING *`,
      [lab_order_id, result_value, unit, reference_range,
       is_abnormal !== undefined ? is_abnormal : false, resulted_at,
       verified_by_provider_id, user.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Lab order not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_LAB_RESULT',
      resource_type: 'lab_result',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { is_abnormal, verified_by_provider_id } = req.body;
    const result = await pool.query(
      `UPDATE lab_results SET is_abnormal = $2, verified_by_provider_id = $3, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id, is_abnormal, verified_by_provider_id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Lab result not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = labResultsController;
module.exports.labResultsController = labResultsController;
