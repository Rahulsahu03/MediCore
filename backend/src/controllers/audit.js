const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');

const auditController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [req.user.tenant_id];
    let paramIndex = 2;
    const filters = ['tenant_id = $1'];
    if (req.query.user_id) { filters.push(`user_id = $${paramIndex++}`); params.push(req.query.user_id); }
    if (req.query.action) { filters.push(`action = $${paramIndex++}`); params.push(req.query.action); }
    if (req.query.resource_type) { filters.push(`resource_type = $${paramIndex++}`); params.push(req.query.resource_type); }
    if (req.query.date_from) { filters.push(`created_at >= $${paramIndex++}`); params.push(req.query.date_from); }
    if (req.query.date_to) { filters.push(`created_at <= $${paramIndex++}`); params.push(req.query.date_to); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM audit_events ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, user_id, action, resource_type, resource_id, metadata, created_at
       FROM audit_events ${where}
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
      'SELECT * FROM audit_events WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user.tenant_id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Audit event not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = auditController;
module.exports.auditController = auditController;
