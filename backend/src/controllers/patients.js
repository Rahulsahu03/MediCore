const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { canAccessPatient } = require('../middleware/record-level-auth');
const { auditLog } = require('../services/audit-service');

function paginate(page, limit) {
  const offset = (page - 1) * limit;
  return { offset, limit };
}

async function checkConsent(pool, patientId, consentType) {
  const result = await pool.query(
    `SELECT 1 FROM consents
     WHERE patient_id = $1 AND consent_type = $2 AND granted = true
     AND (expires_at IS NULL OR expires_at > NOW())
     LIMIT 1`,
    [patientId, consentType]
  );
  return result.rows.length > 0;
}

const patientsController = {
  list: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const { offset, limit: lim } = paginate(page, limit);
    const user = req.user;

    let whereClauses = [];
    let params = [];
    let paramIndex = 1;

    // Tenant and record relationship filtering
    if (user.role === 'patient') {
      whereClauses.push(`user_id = $${paramIndex++}`);
      params.push(user.id);
      whereClauses.push(`tenant_id = $${paramIndex++}`);
      params.push(user.tenant_id);
    } else if (user.role === 'doctor' || user.role === 'nurse') {
      whereClauses.push(`EXISTS (
        SELECT 1
        FROM encounters e
        JOIN providers p ON p.id = e.provider_id AND p.tenant_id = e.tenant_id
        WHERE e.patient_id = patients.id
          AND e.tenant_id = patients.tenant_id
          AND p.user_id = $${paramIndex}
          AND EXISTS (
            SELECT 1 FROM consents c
            WHERE c.patient_id = patients.id
              AND c.tenant_id = patients.tenant_id
              AND c.consent_type = 'clinical_access'
              AND c.granted = true
              AND (c.expires_at IS NULL OR c.expires_at > NOW())
          )
      )`);
      params.push(user.id);
      paramIndex++;
      whereClauses.push(`tenant_id = $${paramIndex++}`);
      params.push(user.tenant_id);
    } else {
      whereClauses.push(`tenant_id = $${paramIndex++}`);
      params.push(user.tenant_id);
    }

    if (req.query.search) {
      whereClauses.push(`(first_name ILIKE $${paramIndex} OR last_name ILIKE $${paramIndex} OR email ILIKE $${paramIndex})`);
      params.push(`%${req.query.search}%`);
    }

    const where = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM patients ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    const patientFields = user.role === 'billing_officer'
      ? 'id, first_name, last_name'
      : `id, first_name, last_name, email, phone, date_of_birth, gender,
         address, emergency_contact_name, emergency_contact_phone, created_at, updated_at`;
    const dataResult = await pool.query(
      `SELECT ${patientFields}
       FROM patients ${where}
       ORDER BY created_at DESC
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, lim, offset]
    );

    res.json({
      data: dataResult.rows,
      meta: { total, page, limit, total_pages: Math.ceil(total / lim) },
      request_id: req.request_id
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    // Record-level authorization
    const allowed = await canAccessPatient(req, id);
    if (!allowed) {
      const err = new Error('Forbidden');
      err.statusCode = 403;
      err.code = 'FORBIDDEN';
      throw err;
    }

    // Consent check for clinical roles accessing sensitive data
    if (['doctor', 'nurse'].includes(user.role)) {
      const hasConsent = await checkConsent(pool, id, 'clinical_access');
      if (!hasConsent) {
        const err = new Error('Patient consent required for clinical access');
        err.statusCode = 403;
        err.code = 'CONSENT_REQUIRED';
        throw err;
      }
    }

    const result = await pool.query(
      `SELECT id, first_name, last_name, email, phone, date_of_birth, gender,
              address, emergency_contact_name, emergency_contact_phone,
              created_at, updated_at
       FROM patients WHERE id = $1 AND tenant_id = $2`,
      [id, user.tenant_id]
    );

    if (result.rows.length === 0) {
      const err = new Error('Patient not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    await auditLog(pool, {
      user_id: user.id,
      action: 'VIEW_PATIENT',
      resource_type: 'patient',
      resource_id: id,
      metadata: { request_id: req.request_id }
    });

    res.json({ data: result.rows[0], request_id: req.request_id });
  }),

  create: asyncHandler(async (req, res) => {
    const user = req.user;
    const {
      first_name, last_name, email, phone, date_of_birth, gender,
      address, emergency_contact_name, emergency_contact_phone
    } = req.body;

    const result = await pool.query(
      `INSERT INTO patients (tenant_id, first_name, last_name, email, phone, date_of_birth, gender,
                             address, emergency_contact_name, emergency_contact_phone, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, first_name, last_name, email, phone, date_of_birth, gender,
                 address, emergency_contact_name, emergency_contact_phone, created_at`,
      [user.tenant_id, first_name, last_name, email, phone, date_of_birth, gender,
       address, emergency_contact_name, emergency_contact_phone, user.id]
    );

    await auditLog(pool, {
      user_id: user.id,
      action: 'CREATE_PATIENT',
      resource_type: 'patient',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });

    res.status(201).json({ data: result.rows[0], request_id: req.request_id });
  }),

  update: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const user = req.user;

    const fields = [];
    const values = [];
    let paramIndex = 1;
    const allowedFields = ['first_name', 'last_name', 'email', 'phone', 'gender', 'address',
      'emergency_contact_name', 'emergency_contact_phone'];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        fields.push(`${field} = $${paramIndex++}`);
        values.push(req.body[field]);
      }
    }

    if (fields.length === 0) {
      const err = new Error('No fields to update');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const allowed = await canAccessPatient(req, id, { write: true });
    if (!allowed) {
      const err = new Error('Forbidden');
      err.statusCode = 403;
      err.code = 'FORBIDDEN';
      throw err;
    }

    values.push(id);
    const result = await pool.query(
      `UPDATE patients SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${paramIndex} AND tenant_id = $${paramIndex + 1}
       RETURNING id, first_name, last_name, email, phone, date_of_birth, gender,
                 address, emergency_contact_name, emergency_contact_phone, updated_at`,
      [...values, user.tenant_id]
    );

    if (result.rows.length === 0) {
      const err = new Error('Patient not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }

    await auditLog(pool, {
      user_id: user.id,
      action: 'UPDATE_PATIENT',
      resource_type: 'patient',
      resource_id: id,
      metadata: { request_id: req.request_id, fields: fields }
    });

    res.json({ data: result.rows[0], request_id: req.request_id });
  })
};

module.exports = patientsController;
module.exports.patientsController = patientsController;
