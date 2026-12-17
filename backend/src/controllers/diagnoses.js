const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { auditLog } = require('../services/audit-service');
const { buildRecordScope } = require('../lib/record-scope');

const diagnosesController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const scope = buildRecordScope(req, 'd', { encounterColumn: 'encounter_id', requireConsent: true });
    const params = scope.params;
    let paramIndex = scope.nextIndex;
    const filters = [scope.where];
    if (req.query.encounter_id) { filters.push(`d.encounter_id = $${paramIndex++}`); params.push(req.query.encounter_id); }
    if (req.query.patient_id) { filters.push(`d.patient_id = $${paramIndex++}`); params.push(req.query.patient_id); }
    const where = `WHERE ${filters.join(' AND ')}`;
    const countResult = await pool.query(`SELECT COUNT(*) FROM diagnoses d ${where}`, params);
    const total = parseInt(countResult.rows[0].count);
    const result = await pool.query(
      `SELECT id, encounter_id, patient_id, code, code_system, description,
              is_primary, confidence, created_at
       FROM diagnoses d ${where}
       ORDER BY d.created_at DESC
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
    const scope = buildRecordScope(req, 'd', { encounterColumn: 'encounter_id', requireConsent: true });
    const idIndex = scope.nextIndex;
    const result = await pool.query(
      `SELECT d.* FROM diagnoses d WHERE d.id = $${idIndex} AND ${scope.where}`,
      [...scope.params, req.params.id]
    );
    if (result.rows.length === 0) {
      const err = new Error('Diagnosis not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const { encounter_id, patient_id, code, code_system, description, is_primary, confidence } = req.body;
    const result = await pool.query(
      `INSERT INTO diagnoses (tenant_id, encounter_id, patient_id, code, code_system, description,
                              is_primary, confidence, created_by)
       SELECT encounter.tenant_id, encounter.id, encounter.patient_id, $4, $5, $6, $7, $8, $9
       FROM encounters encounter
       JOIN providers provider
         ON provider.id = encounter.provider_id AND provider.tenant_id = encounter.tenant_id
       WHERE encounter.id = $2 AND encounter.patient_id = $3 AND encounter.tenant_id = $1
         AND ($10::uuid IS NULL OR provider.user_id = $10)
         AND ($11::boolean = false OR EXISTS (
           SELECT 1 FROM consents consent
           WHERE consent.patient_id = encounter.patient_id AND consent.tenant_id = encounter.tenant_id
             AND consent.consent_type = 'clinical_access' AND consent.granted = true
             AND (consent.expires_at IS NULL OR consent.expires_at > NOW())
         ))
       RETURNING *`,
      [
        user.tenant_id, encounter_id, patient_id, code, code_system, description,
        is_primary !== undefined ? is_primary : false,
        confidence !== undefined ? confidence : null, user.id,
        user.role === 'doctor' ? user.id : null, ['doctor', 'nurse'].includes(user.role)
      ]
    );
    if (!result.rows.length) {
      const err = new Error('Encounter, patient, provider relationship, or consent is not valid.');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_DIAGNOSIS',
      resource_type: 'diagnosis',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = diagnosesController;
module.exports.diagnosesController = diagnosesController;
