const { pool, transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const APPOINTMENT_TRANSITIONS = {
  scheduled: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['in_progress', 'cancelled', 'no_show'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: []
};

function httpError(message, statusCode, code) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

const appointmentsController = {
  availability: asyncHandler(async (req, res) => {
    const duration = Number(req.query.duration_minutes) || 30;
    const result = await pool.query(
      `SELECT schedule.timezone, slot.starts_at,
              to_char(slot.starts_at AT TIME ZONE schedule.timezone, 'HH24:MI') AS local_time
       FROM provider_availability schedule
       JOIN providers provider
         ON provider.id = schedule.provider_id AND provider.tenant_id = schedule.tenant_id
       CROSS JOIN LATERAL generate_series(
         (($3::date + schedule.start_time) AT TIME ZONE schedule.timezone),
         (($3::date + schedule.end_time - make_interval(mins => $4)) AT TIME ZONE schedule.timezone),
         make_interval(mins => $4)
       ) AS slot(starts_at)
       WHERE schedule.tenant_id = $1 AND schedule.provider_id = $2
         AND provider.is_active = true
         AND schedule.day_of_week = EXTRACT(DOW FROM $3::date)::int
         AND slot.starts_at > NOW()
         AND NOT EXISTS (
           SELECT 1 FROM appointments booked
           WHERE booked.tenant_id = $1 AND booked.provider_id = $2
             AND booked.status NOT IN ('cancelled', 'no_show')
             AND booked.scheduled_at < slot.starts_at + make_interval(mins => $4)
             AND booked.scheduled_at + make_interval(mins => booked.duration_minutes) > slot.starts_at
         )
       ORDER BY slot.starts_at`,
      [req.user.tenant_id, req.query.provider_id, req.query.date, duration]
    );
    res.json({
      data: result.rows.map((slot) => ({
        starts_at: slot.starts_at,
        local_time: slot.local_time,
        timezone: slot.timezone,
      })),
      request_id: req.request_id,
    });
  }),

  createAvailability: asyncHandler(async (req, res) => {
    const { provider_id, day_of_week, start_time, end_time, timezone } = req.body;
    const created = await transaction(async (client) => {
      const provider = await client.query(
        'SELECT id FROM providers WHERE id = $1 AND tenant_id = $2 AND is_active = true FOR UPDATE',
        [provider_id, req.user.tenant_id]
      );
      if (!provider.rows.length) {
        throw httpError('Active provider not found in your hospital.', 404, 'NOT_FOUND');
      }

      const overlap = await client.query(
        `SELECT id FROM provider_availability
         WHERE tenant_id = $1 AND provider_id = $2 AND day_of_week = $3
           AND start_time < $5::time AND end_time > $4::time
         LIMIT 1`,
        [req.user.tenant_id, provider_id, day_of_week, start_time, end_time]
      );
      if (overlap.rows.length) {
        throw httpError('Provider availability overlaps an existing schedule.', 409, 'SCHEDULE_CONFLICT');
      }

      const result = await client.query(
        `INSERT INTO provider_availability
           (tenant_id, provider_id, day_of_week, start_time, end_time, timezone, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, provider_id, day_of_week, start_time, end_time, timezone`,
        [req.user.tenant_id, provider_id, day_of_week, start_time, end_time, timezone, req.user.id]
      );
      await client.query(
        'UPDATE providers SET availability_required = true WHERE id = $1 AND tenant_id = $2',
        [provider_id, req.user.tenant_id]
      );
      await auditLog(client, {
        user_id: req.user.id,
        action: 'CREATE_PROVIDER_AVAILABILITY',
        resource_type: 'provider_availability',
        resource_id: result.rows[0].id,
        metadata: { request_id: req.request_id, provider_id, day_of_week },
      });
      return result.rows[0];
    });
    res.status(201).json({ data: created, request_id: req.request_id });
  }),

  listAvailabilitySchedules: asyncHandler(async (req, res) => {
    const result = await pool.query(
      `SELECT id, provider_id, day_of_week, start_time, end_time, timezone
       FROM provider_availability
       WHERE tenant_id = $1 AND provider_id = $2
       ORDER BY day_of_week, start_time`,
      [req.user.tenant_id, req.query.provider_id]
    );
    res.json({ data: result.rows, request_id: req.request_id });
  }),

  deleteAvailability: asyncHandler(async (req, res) => {
    const deleted = await transaction(async (client) => {
      const result = await client.query(
        `DELETE FROM provider_availability
         WHERE id = $1 AND tenant_id = $2
         RETURNING id, provider_id, day_of_week`,
        [req.params.id, req.user.tenant_id]
      );
      if (!result.rows.length) {
        throw httpError('Provider availability was not found.', 404, 'NOT_FOUND');
      }
      await auditLog(client, {
        user_id: req.user.id,
        action: 'DELETE_PROVIDER_AVAILABILITY',
        resource_type: 'provider_availability',
        resource_id: req.params.id,
        metadata: { request_id: req.request_id, provider_id: result.rows[0].provider_id },
      });
      return result.rows[0];
    });
    res.json({ data: deleted, request_id: req.request_id });
  }),

  listWaitlist: asyncHandler(async (req, res) => {
    const scope = buildRecordScope(req, 'waitlist', { providerColumn: 'provider_id' });
    const result = await pool.query(
      `SELECT waitlist.id, waitlist.patient_id, waitlist.provider_id, waitlist.appointment_id,
              waitlist.appointment_type, waitlist.requested_date, waitlist.time_preference,
              waitlist.status, waitlist.created_at
       FROM appointment_waitlist waitlist
       WHERE ${scope.where}
       ORDER BY waitlist.requested_date, waitlist.created_at`,
      scope.params
    );
    res.json({ data: result.rows, request_id: req.request_id });
  }),

  joinWaitlist: asyncHandler(async (req, res) => {
    const { provider_id, appointment_type, requested_date, time_preference = 'any' } = req.body;
    const waitlistEntry = await transaction(async (client) => {
      let patientId = req.body.patient_id;
      if (req.user.role === 'patient') {
        const patient = await client.query(
          'SELECT id FROM patients WHERE user_id = $1 AND tenant_id = $2',
          [req.user.id, req.user.tenant_id]
        );
        if (!patient.rows.length) {
          throw httpError('Your patient profile is not linked.', 404, 'PATIENT_PROFILE_NOT_FOUND');
        }
        patientId = patient.rows[0].id;
      }

      const result = await client.query(
        `INSERT INTO appointment_waitlist
           (tenant_id, patient_id, provider_id, appointment_type, requested_date, time_preference, created_by)
         SELECT $1, patient.id, provider.id, $4, $5, $6, $7
         FROM patients patient
         LEFT JOIN providers provider ON provider.id = $3 AND provider.tenant_id = $1 AND provider.is_active = true
         WHERE patient.id = $2 AND patient.tenant_id = $1
           AND ($3::uuid IS NULL OR provider.id IS NOT NULL)
         RETURNING id, patient_id, provider_id, appointment_type, requested_date, time_preference, status, created_at`,
        [req.user.tenant_id, patientId, provider_id || null, appointment_type, requested_date, time_preference, req.user.id]
      );
      if (!result.rows.length) {
        throw httpError('Patient or provider was not found in your hospital.', 404, 'NOT_FOUND');
      }
      await auditLog(client, {
        user_id: req.user.id,
        action: 'JOIN_APPOINTMENT_WAITLIST',
        resource_type: 'appointment_waitlist',
        resource_id: result.rows[0].id,
        metadata: { request_id: req.request_id, requested_date },
      });
      return result.rows[0];
    });
    res.status(201).json({ data: waitlistEntry, request_id: req.request_id });
  }),

  updateWaitlist: asyncHandler(async (req, res) => {
    const { status, appointment_id } = req.body;
    const scope = buildRecordScope(req, 'waitlist', { providerColumn: 'provider_id' });
    const idIndex = scope.nextIndex;
    const updated = await transaction(async (client) => {
      const current = await client.query(
        `SELECT waitlist.status, waitlist.patient_id, waitlist.provider_id
         FROM appointment_waitlist waitlist
         WHERE waitlist.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, req.params.id]
      );
      if (!current.rows.length) {
        throw httpError('Waitlist entry not found.', 404, 'NOT_FOUND');
      }

      const entry = current.rows[0];
      if (status === 'contacted' && entry.status !== 'waiting') {
        throw httpError('Only waiting requests can be marked contacted.', 409, 'INVALID_STATE_TRANSITION');
      }
      if (status === 'booked' && entry.status !== 'contacted') {
        throw httpError('Contact the patient before marking the request booked.', 409, 'INVALID_STATE_TRANSITION');
      }

      if (status === 'booked') {
        if (!appointment_id) {
          throw httpError('An appointment is required to complete the waitlist request.', 400, 'VALIDATION_ERROR');
        }
        const appointment = await client.query(
          `SELECT id FROM appointments
           WHERE id = $1 AND tenant_id = $2 AND patient_id = $3
             AND ($4::uuid IS NULL OR provider_id = $4)
             AND status = 'scheduled'`,
          [appointment_id, req.user.tenant_id, entry.patient_id, entry.provider_id]
        );
        if (!appointment.rows.length) {
          throw httpError('Appointment must be a scheduled booking for the same patient and requested provider.', 409, 'WAITLIST_APPOINTMENT_MISMATCH');
        }
      }

      const result = await client.query(
        `UPDATE appointment_waitlist waitlist
         SET status = $${idIndex + 1}, appointment_id = $${idIndex + 2}, updated_at = NOW()
         WHERE waitlist.id = $${idIndex} AND ${scope.where}
         RETURNING waitlist.id, waitlist.patient_id, waitlist.provider_id, waitlist.appointment_type,
                   waitlist.requested_date, waitlist.time_preference, waitlist.status,
                   waitlist.appointment_id, waitlist.updated_at`,
        [...scope.params, req.params.id, status, status === 'booked' ? appointment_id : null]
      );
      await auditLog(client, {
        user_id: req.user.id,
        action: 'UPDATE_APPOINTMENT_WAITLIST',
        resource_type: 'appointment_waitlist',
        resource_id: req.params.id,
        metadata: { request_id: req.request_id, status, appointment_id: appointment_id || null },
      });
      return result.rows[0];
    });
    res.json({ data: updated, request_id: req.request_id });
  }),

  cancelWaitlist: asyncHandler(async (req, res) => {
    const scope = buildRecordScope(req, 'waitlist', { providerColumn: 'provider_id' });
    const idIndex = scope.nextIndex;
    const cancelled = await transaction(async (client) => {
      const current = await client.query(
        `SELECT waitlist.status FROM appointment_waitlist waitlist
         WHERE waitlist.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, req.params.id]
      );
      if (!current.rows.length) {
        throw httpError('Waitlist entry not found.', 404, 'NOT_FOUND');
      }
      if (!['waiting', 'contacted'].includes(current.rows[0].status)) {
        throw httpError('This waitlist entry can no longer be cancelled.', 409, 'INVALID_STATE_TRANSITION');
      }
      const result = await client.query(
        `UPDATE appointment_waitlist waitlist SET status = 'cancelled', updated_at = NOW()
         WHERE waitlist.id = $${idIndex} AND ${scope.where} RETURNING waitlist.*`,
        [...scope.params, req.params.id]
      );
      await auditLog(client, {
        user_id: req.user.id,
        action: 'CANCEL_APPOINTMENT_WAITLIST',
        resource_type: 'appointment_waitlist',
        resource_id: req.params.id,
        metadata: { request_id: req.request_id },
      });
      return result.rows[0];
    });
    res.json({ data: cancelled, request_id: req.request_id });
  }),

  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'a', { providerColumn: 'provider_id' });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.provider_id) { filters.push(`a.provider_id = $${paramIndex++}`); params.push(req.query.provider_id); }
    if (req.query.patient_id) { filters.push(`a.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.status) { filters.push(`a.status = $${paramIndex++}`); params.push(req.query.status); }
    if (req.query.date_from) { filters.push(`a.scheduled_at >= $${paramIndex++}`); params.push(req.query.date_from); }
    if (req.query.date_to) { filters.push(`a.scheduled_at <= $${paramIndex++}`); params.push(req.query.date_to); }
    const where = `WHERE ${filters.join(' AND ')}`;

    const countResult = await pool.query(`SELECT COUNT(*) FROM appointments a ${where}`, params);
    const total = parseInt(countResult.rows[0].count);

    const result = await pool.query(
      `SELECT id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes,
              status, reason, idempotency_key, created_at, updated_at
       FROM appointments a ${where}
       ORDER BY a.scheduled_at ASC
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
    const scope = buildRecordScope(req, 'a', { providerColumn: 'provider_id' });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT a.* FROM appointments a WHERE a.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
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
          'SELECT id FROM appointments WHERE idempotency_key = $1 AND tenant_id = $2 LIMIT 1',
          [idempotency_key, user.tenant_id]
        );
        if (existing.rows.length > 0) {
          return { status: 200, body: { data: existing.rows[0], message: 'Duplicate request - idempotent', request_id: req.request_id } };
        }
      }

      // Overlap prevention with advisory lock for concurrency safety
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('appointment_overlap_' || $1))`, [provider_id]);

      const relationships = await client.query(
        `SELECT patient.id AS patient_id, patient.user_id AS patient_user_id,
                provider.id AS provider_id, provider.user_id
         FROM patients patient
         JOIN providers provider ON provider.tenant_id = patient.tenant_id
         WHERE patient.id = $1 AND provider.id = $2 AND patient.tenant_id = $3
         FOR UPDATE OF provider`,
        [patient_id, provider_id, user.tenant_id]
      );
      if (!relationships.rows.length) {
        const err = new Error('Patient or provider was not found in your hospital.');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (user.role === 'doctor' && relationships.rows[0].user_id !== user.id) {
        const err = new Error('You can only book appointments with your own provider account.');
        err.statusCode = 403;
        err.code = 'FORBIDDEN';
        throw err;
      }
      if (user.role === 'patient' && relationships.rows[0].patient_user_id !== user.id) {
        const err = new Error('You can only book appointments for your own patient account.');
        err.statusCode = 403;
        err.code = 'FORBIDDEN';
        throw err;
      }

      const start = new Date(scheduled_at);
      const dur = parseInt(duration_minutes) || 30;
      const end = new Date(start.getTime() + dur * 60000);

      const configured = await client.query(
        'SELECT availability_required AS has_schedule FROM providers WHERE id = $1 AND tenant_id = $2',
        [provider_id, user.tenant_id]
      );
      if (configured.rows[0].has_schedule) {
        const withinSchedule = await client.query(
          `SELECT 1 FROM provider_availability schedule
           WHERE schedule.tenant_id = $1 AND schedule.provider_id = $2
             AND schedule.day_of_week = EXTRACT(DOW FROM ($3::timestamptz AT TIME ZONE schedule.timezone))::int
             AND ($3::timestamptz AT TIME ZONE schedule.timezone)::time >= schedule.start_time
             AND (($3::timestamptz AT TIME ZONE schedule.timezone)
                  + make_interval(mins => $4))::time <= schedule.end_time
           LIMIT 1`,
          [user.tenant_id, provider_id, start.toISOString(), dur]
        );
        if (!withinSchedule.rows.length) {
          throw httpError('Appointment is outside the provider schedule.', 409, 'OUTSIDE_PROVIDER_AVAILABILITY');
        }
      }

      const overlap = await client.query(
        `SELECT id FROM appointments
         WHERE provider_id = $1
           AND tenant_id = $4
           AND status NOT IN ('cancelled', 'no_show')
           AND scheduled_at < $2
           AND (scheduled_at + interval '1 minute' * duration_minutes) > $3`,
        [provider_id, end.toISOString(), start.toISOString(), user.tenant_id]
      );

      if (overlap.rows.length > 0) {
        const err = new Error('Appointment overlaps with an existing appointment for this provider');
        err.statusCode = 409;
        err.code = 'APPOINTMENT_CONFLICT';
        throw err;
      }

      const result = await client.query(
        `INSERT INTO appointments (tenant_id, patient_id, provider_id, appointment_type, scheduled_at,
                                   duration_minutes, status, reason, idempotency_key, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'scheduled', $7, $8, $9)
         RETURNING id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes,
                   status, reason, idempotency_key, created_at`,
        [user.tenant_id, patient_id, provider_id, appointment_type, scheduled_at, dur, reason, idempotency_key || null, user.id]
      );

      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [user.tenant_id, user.id, 'CREATE_APPOINTMENT', 'appointment', result.rows[0].id,
         JSON.stringify({ request_id: req.request_id, idempotency_key })]
      );

      return { status: 201, body: { data: result.rows[0], request_id: req.request_id } };
    }).then(({ status, body }) => res.status(status).json(body));
  }),

  update: asyncHandler(async (req, res) => {
    const scope = buildRecordScope(req, 'a', { providerColumn: 'provider_id' });
    const idIndex = scope.nextIndex;
    const statusIndex = idIndex + 1;
    const appointment = await transaction(async (client) => {
      const current = await client.query(
        `SELECT a.status FROM appointments a WHERE a.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, req.params.id]
      );
      if (!current.rows.length) {
        const err = new Error('Appointment not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (!APPOINTMENT_TRANSITIONS[current.rows[0].status]?.includes(req.body.status)) {
        const err = new Error('Appointment status transition is not allowed.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE appointments a SET status = $${statusIndex}, updated_at = NOW()
         WHERE a.id = $${idIndex} AND ${scope.where} RETURNING a.*`,
        [...scope.params, req.params.id, req.body.status]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'UPDATE_APPOINTMENT_STATUS', 'appointment', $3, $4)`,
        [req.user.tenant_id, req.user.id, req.params.id, JSON.stringify({ status: req.body.status, request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: appointment, request_id: req.request_id });
  }),

  cancel: asyncHandler(async (req, res) => {
    const scope = buildRecordScope(req, 'a', { providerColumn: 'provider_id' });
    const idIndex = scope.nextIndex;
    const appointment = await transaction(async (client) => {
      const current = await client.query(
        `SELECT a.status FROM appointments a WHERE a.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, req.params.id]
      );
      if (!current.rows.length) {
        const err = new Error('Appointment not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      const allowed = APPOINTMENT_TRANSITIONS[current.rows[0].status] || [];
      if (!allowed.includes('cancelled') || (req.user.role === 'patient' && current.rows[0].status !== 'scheduled')) {
        const err = new Error('Appointment cannot be cancelled from its current status.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE appointments a SET status = 'cancelled', updated_at = NOW()
         WHERE a.id = $${idIndex} AND ${scope.where} RETURNING a.*`,
        [...scope.params, req.params.id]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'CANCEL_APPOINTMENT', 'appointment', $3, $4)`,
        [req.user.tenant_id, req.user.id, req.params.id, JSON.stringify({ request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: appointment, request_id: req.request_id });
  })
};

module.exports = appointmentsController;
module.exports.appointmentsController = appointmentsController;
