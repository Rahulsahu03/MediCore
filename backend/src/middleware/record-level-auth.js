const { pool } = require('../lib/db');

async function canAccessPatient(req, patientId, { write = false } = {}) {
  const { id: userId, role, tenant_id: tenantId } = req.user;

  if (role === 'hospital_administrator' || role === 'receptionist') {
    return Boolean(tenantId);
  }

  if (role === 'patient') {
    const result = await pool.query(
      `SELECT 1 FROM patients
       WHERE id = $1 AND user_id = $2 AND tenant_id = $3
       LIMIT 1`,
      [patientId, userId, tenantId]
    );
    return result.rows.length > 0;
  }

  if (!write && ['doctor', 'nurse'].includes(role)) {
    const result = await pool.query(
      `SELECT 1
       FROM patients patient
       WHERE patient.id = $1
         AND patient.tenant_id = $3
         AND EXISTS (
           SELECT 1
           FROM encounters encounter
           JOIN providers provider
             ON provider.id = encounter.provider_id
            AND provider.tenant_id = encounter.tenant_id
           WHERE encounter.patient_id = patient.id
             AND encounter.tenant_id = patient.tenant_id
             AND provider.user_id = $2
         )
       LIMIT 1`,
      [patientId, userId, tenantId]
    );
    return result.rows.length > 0;
  }

  return false;
}

module.exports = { canAccessPatient };
