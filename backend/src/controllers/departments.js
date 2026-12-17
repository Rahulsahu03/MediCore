const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const departmentsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const result = await pool.query(
      `SELECT id, name, description, head_provider_id, created_at, updated_at
       FROM departments WHERE tenant_id = $1
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.tenant_id, limit, offset]
    );
    const countResult = await pool.query('SELECT COUNT(*) FROM departments WHERE tenant_id = $1', [req.user.tenant_id]);
    const total = parseInt(countResult.rows[0].count);
    res.json({
      data: result.rows,
      meta: { total, page, limit, total_pages: Math.ceil(total / limit) },
      request_id: req.request_id
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const result = await pool.query('SELECT * FROM departments WHERE id = $1 AND tenant_id = $2', [req.params.id, req.user.tenant_id]);
    if (result.rows.length === 0) {
      const err = new Error('Department not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { name, description, head_provider_id } = req.body;
    const result = await pool.query(
      `INSERT INTO departments (tenant_id, name, description, head_provider_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [user.tenant_id, name, description, head_provider_id]
    );
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_DEPARTMENT',
      resource_type: 'department',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = departmentsController;
module.exports.departmentsController = departmentsController;
