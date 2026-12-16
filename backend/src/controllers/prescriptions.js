const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const prescriptionsController = {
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
    const countResult = await pool.query(`SELECT COUNT(*) FROM prescriptions ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, encounter_id, medication_name, dosage, frequency, quantity,
              refills_allowed, start_date, end_date, instructions, diagnosis_id, status,
              created_at, updated_at
       FROM prescriptions ${where}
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
    const result = await pool.query('SELECT * FROM prescriptions WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      const err = new Error('Prescription not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const {
      patient_id, encounter_id, medication_name, dosage, frequency, quantity,
      refills_allowed, start_date, end_date, instructions, diagnosis_id
    } = req.body;
    const result = await pool.query(
      `INSERT INTO prescriptions (patient_id, encounter_id, medication_name, dosage, frequency,
                                 quantity, refills_allowed, start_date, end_date, instructions,
                                 diagnosis_id, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active', $12)
       RETURNING *`,
      [patient_id, encounter_id, medication_name, dosage, frequency, quantity,
       refills_allowed || 0, start_date, end_date, instructions, diagnosis_id, user.id]
    );
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_PRESCRIPTION',
      resource_type: 'prescription',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    const result = await pool.query(
      `UPDATE prescriptions SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, status]
    );
    if (result.rows.length === 0) {
      const err = new Error('Prescription not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = prescriptionsController;
module.exports.prescriptionsController = prescriptionsController;
