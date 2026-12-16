const { pool, transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');

const appointmentsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const params = [];
    let paramIndex = 1;
    let where = '';

    const filters = [];
    if (req.query.provider_id) { filters.push(`provider_id = $${paramIndex++}`); params.push(req.query.provider_id); }
    if (req.query.patient_id) { filters.push(`patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.status) { filters.push(`status = $${paramIndex++}`); params.push(req.query.status); }
    if (req.query.date_from) { filters.push(`scheduled_at >= $${paramIndex++}`); params.push(req.query.date_from); }
    if (req.query.date_to) { filters.push(`scheduled_at <= $${paramIndex++}`); params.push(req.query.date_to); }
    if (filters.length) where = `WHERE ${filters.join(' AND ')}`;

    const countResult = await pool.query(`SELECT COUNT(*) FROM appointments ${where}`, params);
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
      `SELECT id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes,
              status, reason, idempotency_key, created_at, updated_at
       FROM appointments ${where}
       ORDER BY scheduled_at ASC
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
    const result = await pool.query('SELECT * FROM appointments WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      const err = new Error('Appointment not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { patient_id, provider_id, appointment_type, scheduled_at, duration_minutes, reason, idempotency_key } = req.body;

    return transaction(async (client) => {
      // Idempotency check
      if (idempotency_key) {
        const existing = await client.query(
          'SELECT id FROM appointments WHERE idempotency_key = $1 LIMIT 1',
          [idempotency_key]
        );
        if (existing.rows.length > 0) {
          return { status: 200, body: { data: existing.rows[0], message: 'Duplicate request - idempotent', request_id: req.request_id } };
        }
      }

      // Overlap prevention with advisory lock for concurrency safety
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('appointment_overlap_' || $1))`, [provider_id]);

      const start = new Date(scheduled_at);
      const dur = parseInt(duration_minutes) || 30;
      const end = new Date(start.getTime() + dur * 60000);

      const overlap = await client.query(
        `SELECT id FROM appointments
         WHERE provider_id = $1
           AND status NOT IN ('cancelled', 'no_show')
           AND scheduled_at < $2
           AND (scheduled_at + interval '1 minute' * duration_minutes) > $3`,
        [provider_id, end.toISOString(), start.toISOString()]
      );

      if (overlap.rows.length > 0) {
        const err = new Error('Appointment overlaps with an existing appointment for this provider');
        err.statusCode = 409;
        err.code = 'APPOINTMENT_CONFLICT';
        throw err;
      }

      const result = await client.query(
        `INSERT INTO appointments (patient_id, provider_id, appointment_type, scheduled_at,
                                   duration_minutes, status, reason, idempotency_key, created_by)
         VALUES ($1, $2, $3, $4, $5, 'scheduled', $6, $7, $8)
         RETURNING id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes,
                   status, reason, idempotency_key, created_at`,
        [patient_id, provider_id, appointment_type, scheduled_at, dur, reason, idempotency_key || null, user.id]
      );

      await client.query(
        `INSERT INTO audit_events (user_id, action, resource_type, resource_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [user.id, 'CREATE_APPOINTMENT', 'appointment', result.rows[0].id,
         JSON.stringify({ request_id: req.request_id, idempotency_key })]
      );

      return { status: 201, body: { data: result.rows[0], request_id: req.request_id } };
    }).then(({ status, body }) => res.status(status).json(body));
  }),

  update: asyncHandler(async (req, res) => {
    const result = await pool.query(
      `UPDATE appointments SET status = $2, updated_at = NOW() WHERE id = $1
       RETURNING *`,
      [req.params.id, req.body.status]
    );
    if (result.rows.length === 0) {
      const err = new Error('Appointment not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  cancel: asyncHandler(async (req, res) => {
    const result = await pool.query(
      `UPDATE appointments SET status = 'cancelled', updated_at = NOW() WHERE id = $1
       RETURNING *`,
      [req.params.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Appointment not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = appointmentsController;
module.exports.appointmentsController = appointmentsController;
