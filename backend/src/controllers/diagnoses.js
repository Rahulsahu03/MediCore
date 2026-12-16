const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const diagnosesController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let filters = [];
    if (req.query.encounter_id) { filters.push(`encounter_id = $${paramIndex++}`); params.push(req.query.encounter_id); }
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const countResult = await pool.query(`SELECT COUNT(*) FROM diagnoses ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, encounter_id, patient_id, code, code_system, description,
              is_primary, confidence, created_at
       FROM diagnoses ${where}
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
    const result = await pool.query('SELECT * FROM diagnoses WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      const err = new Error('Diagnosis not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { encounter_id, patient_id, code, code_system, description, is_primary, confidence } = req.body;
    const result = await pool.query(
      `INSERT INTO diagnoses (encounter_id, patient_id, code, code_system, description,
                              is_primary, confidence, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [encounter_id, patient_id, code, code_system, description,
       is_primary !== undefined ? is_primary : false,
       confidence !== undefined ? confidence : null, user.id]
    );
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_DIAGNOSIS',
      resource_type: 'diagnosis',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = diagnosesController;
module.exports.diagnosesController = diagnosesController;
