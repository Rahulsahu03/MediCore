async function auditLog(pool, { user_id, action, resource_type, resource_id, metadata }) {
  await pool.query(
    `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata, created_at)
     SELECT tenant_id, id, $2, $3, $4, $5, NOW()
     FROM users WHERE id = $1`,
    [user_id, action, resource_type, resource_id, metadata ? JSON.stringify(metadata) : null]
  );
}

module.exports = { auditLog };
