const { pool, transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const ENCOUNTER_TRANSITIONS = {
  scheduled: ['arrived', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: []
};

const encountersController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'e', { providerColumn: 'provider_id', requireConsent: true });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.patient_id) { filters.push(`e.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.provider_id) { filters.push(`e.provider_id = $${paramIndex++}`); params.push(req.query.provider_id); }
    if (req.query.status) { filters.push(`e.status = $${paramIndex++}`); params.push(req.query.status); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM encounters e ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, provider_id, appointment_id, encounter_type, scheduled_at,
              status, reason, created_at, updated_at
       FROM encounters e ${where}
       ORDER BY e.scheduled_at DESC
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
    const scope = buildRecordScope(req, 'e', { providerColumn: 'provider_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT e.* FROM encounters e WHERE e.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Encounter not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { patient_id, provider_id, appointment_id, encounter_type, scheduled_at, reason } = req.body;
    const result = await pool.query(
      `INSERT INTO encounters (tenant_id, patient_id, provider_id, appointment_id, encounter_type,
                               scheduled_at, status, reason, created_by)
       SELECT $1, patient.id, provider.id, appointment.id, $5, $6, 'scheduled', $7, $8
       FROM patients patient
       JOIN providers provider
         ON provider.id = $3 AND provider.tenant_id = patient.tenant_id
       LEFT JOIN appointments appointment
         ON appointment.id = $4
        AND appointment.tenant_id = patient.tenant_id
        AND appointment.patient_id = patient.id
        AND appointment.provider_id = provider.id
       WHERE patient.id = $2 AND patient.tenant_id = $1
         AND ($4::uuid IS NULL OR appointment.id IS NOT NULL)
         AND ($9::uuid IS NULL OR provider.user_id = $9)
         AND ($10::boolean = false OR EXISTS (
           SELECT 1 FROM consents consent
           WHERE consent.patient_id = patient.id AND consent.tenant_id = patient.tenant_id
             AND consent.consent_type = 'clinical_access' AND consent.granted = true
             AND (consent.expires_at IS NULL OR consent.expires_at > NOW())
         ))
       RETURNING *`,
      [
        user.tenant_id, patient_id, provider_id, appointment_id || null, encounter_type,
        scheduled_at, reason, user.id,
        ['doctor', 'nurse'].includes(user.role) ? user.id : null,
        ['doctor', 'nurse'].includes(user.role)
      ]
    );
    if (result.rows.length === 0) {
      const err = new Error('Patient, provider, appointment, or consent is not valid for this encounter.');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_ENCOUNTER',
      resource_type: 'encounter',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    const scope = buildRecordScope(req, 'e', { providerColumn: 'provider_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const statusIndex = idIndex + 1;
    const updated = await transaction(async (client) => {
      const current = await client.query(
        `SELECT e.status FROM encounters e WHERE e.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, id]
      );
      if (!current.rows.length) {
        const err = new Error('Encounter not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (!ENCOUNTER_TRANSITIONS[current.rows[0].status]?.includes(status)) {
        const err = new Error('Encounter status transition is not allowed.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE encounters e SET status = $${statusIndex}, updated_at = NOW()
         WHERE e.id = $${idIndex} AND ${scope.where} RETURNING e.*`,
        [...scope.params, id, status]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'UPDATE_ENCOUNTER_STATUS', 'encounter', $3, $4)`,
        [req.user.tenant_id, req.user.id, id, JSON.stringify({ status, request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: updated, request_id: req.request_id });
  })
};

module.exports = encountersController;
module.exports.encountersController = encountersController;
