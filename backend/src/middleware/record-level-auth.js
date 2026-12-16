const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

function buildRecordAccessFilter(req, resourceType, resourceIdParam = 'id') {
  const user = req.user;
  const resourceId = req.params[resourceIdParam];

  // Admin can access everything
  if (user.role === 'hospital_administrator') {
    return { allowed: true, filter: '' };
  }

  // Doctor/nurse can access records for patients they have encounters/appointments with
  if (['doctor', 'nurse'].includes(user.role)) {
    return {
      allowed: true,
      filter: `
        AND EXISTS (
          SELECT 1 FROM encounters e
          WHERE e.patient_id = $1 AND e.provider_id = $2
        )
      `,
      params: [resourceId, user.id]
    };
  }

  // Receptionist can access patient registration data
  if (user.role === 'receptionist') {
    return { allowed: true, filter: '' };
  }

  // Billing officer can access billing-related patient data
  if (user.role === 'billing_officer') {
    return { allowed: true, filter: '' };
  }

  // Patient can only access their own records
  if (user.role === 'patient') {
    return {
      allowed: true,
      filter: `AND $1 = $2`,
      params: [resourceId, user.id]
    };
  }

  return { allowed: false, filter: '' };
}

module.exports = { buildRecordAccessFilter };
