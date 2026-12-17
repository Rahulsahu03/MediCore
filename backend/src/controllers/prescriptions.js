const { pool, transaction } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const PRESCRIPTION_TRANSITIONS = {
  active: ['completed', 'cancelled', 'discontinued'],
  completed: [],
  cancelled: [],
  discontinued: []
};

const prescriptionsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'rx', { encounterColumn: 'encounter_id', requireConsent: true });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.patient_id) { filters.push(`rx.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    if (req.query.encounter_id) { filters.push(`rx.encounter_id = $${paramIndex++}`); params.push(req.query.encounter_id); }
    if (req.query.status) { filters.push(`rx.status = $${paramIndex++}`); params.push(req.query.status); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM prescriptions rx ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, patient_id, encounter_id, medication_name, dosage, frequency, quantity,
              refills_allowed, start_date, end_date, instructions, diagnosis_id, status,
              created_at, updated_at
       FROM prescriptions rx ${where}
       ORDER BY rx.created_at DESC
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
    const scope = buildRecordScope(req, 'rx', { encounterColumn: 'encounter_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT rx.* FROM prescriptions rx WHERE rx.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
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
      `INSERT INTO prescriptions (tenant_id, patient_id, encounter_id, medication_name, dosage, frequency,
                                 quantity, refills_allowed, start_date, end_date, instructions,
                                 diagnosis_id, status, created_by)
       SELECT encounter.tenant_id, encounter.patient_id, encounter.id, $4, $5, $6, $7, $8, $9,
              $10, $11, $12, 'active', $13
       FROM encounters encounter
       JOIN providers provider
         ON provider.id = encounter.provider_id AND provider.tenant_id = encounter.tenant_id
       WHERE encounter.patient_id = $2 AND encounter.id = $3 AND encounter.tenant_id = $1
         AND ($14::uuid IS NULL OR provider.user_id = $14)
         AND ($15::boolean = false OR EXISTS (
           SELECT 1 FROM consents consent
           WHERE consent.patient_id = encounter.patient_id AND consent.tenant_id = encounter.tenant_id
             AND consent.consent_type = 'clinical_access' AND consent.granted = true
             AND (consent.expires_at IS NULL OR consent.expires_at > NOW())
         ))
         AND ($12::uuid IS NULL OR EXISTS (
           SELECT 1 FROM diagnoses diagnosis
           WHERE diagnosis.id = $12 AND diagnosis.patient_id = encounter.patient_id
             AND diagnosis.encounter_id = encounter.id AND diagnosis.tenant_id = encounter.tenant_id
         ))
       RETURNING *`,
      [
        user.tenant_id, patient_id, encounter_id, medication_name, dosage, frequency, quantity,
        refills_allowed || 0, start_date, end_date, instructions, diagnosis_id || null, user.id,
        user.role === 'doctor' ? user.id : null, ['doctor', 'nurse'].includes(user.role)
      ]
    );
    if (!result.rows.length) {
      const err = new Error('Encounter, patient, diagnosis, provider relationship, or consent is not valid.');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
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
    const scope = buildRecordScope(req, 'rx', { encounterColumn: 'encounter_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const statusIndex = idIndex + 1;
    const updated = await transaction(async (client) => {
      const current = await client.query(
        `SELECT rx.status FROM prescriptions rx WHERE rx.id = $${idIndex} AND ${scope.where} FOR UPDATE`,
        [...scope.params, id]
      );
      if (!current.rows.length) {
        const err = new Error('Prescription not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (!PRESCRIPTION_TRANSITIONS[current.rows[0].status]?.includes(status)) {
        const err = new Error('Prescription status transition is not allowed.');
        err.statusCode = 409;
        err.code = 'INVALID_STATE_TRANSITION';
        throw err;
      }
      const result = await client.query(
        `UPDATE prescriptions rx SET status = $${statusIndex}, updated_at = NOW()
         WHERE rx.id = $${idIndex} AND ${scope.where} RETURNING rx.*`,
        [...scope.params, id, status]
      );
      await client.query(
        `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata)
         VALUES ($1, $2, 'UPDATE_PRESCRIPTION_STATUS', 'prescription', $3, $4)`,
        [req.user.tenant_id, req.user.id, id, JSON.stringify({ status, request_id: req.request_id })]
      );
      return result.rows[0];
    });
    res.json({ data: updated, request_id: req.request_id });
  })
};

module.exports = prescriptionsController;
module.exports.prescriptionsController = prescriptionsController;
