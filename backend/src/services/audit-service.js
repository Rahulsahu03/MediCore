const { pool } = require('../middleware/auth');

async function auditLog(pool, { user_id, action, resource_type, resource_id, metadata }) {
  await pool.query(
    `INSERT INTO audit_events (user_id, action, resource_type, resource_id, metadata, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())`,
    [user_id, action, resource_type, resource_id, metadata ? JSON.stringify(metadata) : null]
  );
}

module.exports = { auditLog };
