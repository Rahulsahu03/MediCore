const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const labOrdersController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let filters = [];
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.encounter_id) { filters.push(`encounter_id = $${paramIndex++}`); params.push(req.query.encounter_id); }
    if (req.query.status) { filters.push(`status = $${paramIndex++}`); params.push(req.query.status); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query(`SELECT COUNT(*) FROM lab_orders ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, encounter_id, test_name, test_code, priority,
              clinical_notes, ordered_by_provider_id, status, created_at, updated_at
       FROM lab_orders ${where}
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
    const result = await pool.query('SELECT * FROM lab_orders WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      const err = new Error('Lab order not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { patient_id, encounter_id, test_name, test_code, priority, clinical_notes, ordered_by_provider_id } = req.body;
    const result = await pool.query(
      `INSERT INTO lab_orders (patient_id, encounter_id, test_name, test_code, priority,
                               clinical_notes, ordered_by_provider_id, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'ordered', $8)
       RETURNING *`,
      [patient_id, encounter_id, test_name, test_code, priority || 'routine',
       clinical_notes, ordered_by_provider_id, user.id]
    );
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_LAB_ORDER',
      resource_type: 'lab_order',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    const result = await pool.query(
      `UPDATE lab_orders SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, status]
    );
    if (result.rows.length === 0) {
      const err = new Error('Lab order not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = labOrdersController;
module.exports.labOrdersController = labOrdersController;
