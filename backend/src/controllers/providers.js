const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const providersController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let where = '';

    if (req.query.department_id) {
      where = `WHERE department_id = $${paramIndex++}`;
      params.push(req.query.department_id);
    }

    const countResult = await pool.query(`SELECT COUNT(*) FROM providers ${where}`, params);
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
      `SELECT id, first_name, last_name, email, specialty, department_id, license_number,
              phone, is_active, created_at, updated_at
       FROM providers ${where}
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
    const result = await pool.query(
      `SELECT id, first_name, last_name, email, specialty, department_id, license_number,
              phone, is_active, created_at, updated_at
       FROM providers WHERE id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Provider not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { first_name, last_name, email, specialty, department_id, license_number, phone } = req.body;

    const result = await pool.query(
      `INSERT INTO providers (first_name, last_name, email, specialty, department_id,
                             license_number, phone, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, first_name, last_name, email, specialty, department_id,
                 license_number, phone, is_active, created_at`,
      [first_name, last_name, email, specialty, department_id, license_number, phone, user.id]
    );

    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_PROVIDER',
      resource_type: 'provider',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });

    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = providersController;
module.exports.providersController = providersController;
