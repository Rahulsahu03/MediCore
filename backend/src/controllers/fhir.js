const { pool, transaction } = require('../lib/db');
const { canAccessPatient } = require('../middleware/record-level-auth');
const {
  validateResourceType,
  validateResourceId,
  fromFhir,
  toFhir
} = require('../services/fhir');

const notificationReceipts = [];

function httpError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function sanitizeError(error) {
  if (error.statusCode) return error;
  return httpError(500, 'FHIR_SANDBOX_ERROR', 'FHIR sandbox request failed');
}

function resourceNotFound() {
  return httpError(404, 'NOT_FOUND', 'FHIR resource not found');
}

function requireLocalSandbox() {
  if (process.env.NODE_ENV === 'production') {
    throw httpError(404, 'NOT_FOUND', 'FHIR sandbox is available only in local non-production environments');
  }
}

function requireTenant(req) {
  const tenantId = req.user && req.user.tenant_id;
  if (typeof tenantId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
    throw httpError(403, 'TENANT_REQUIRED', 'A valid tenant context is required');
  }
}

function mapReadQuery(resourceType) {
  const queries = {
    Patient: `SELECT id, first_name, last_name, email, phone, date_of_birth, gender, address
              FROM patients WHERE id = $1 AND tenant_id = $2 AND fhir_synthetic = true`,
    Appointment: `SELECT id, patient_id, provider_id, appointment_type, scheduled_at,
                         duration_minutes, status, reason
                  FROM appointments WHERE id = $1 AND tenant_id = $2 AND fhir_synthetic = true`,
    Encounter: `SELECT id, patient_id, provider_id, encounter_type, scheduled_at, status, reason
                FROM encounters WHERE id = $1 AND tenant_id = $2 AND fhir_synthetic = true`,
    Observation: `SELECT result.id, result.patient_id, result.result_value, result.unit, result.resulted_at,
                         order_row.test_name, order_row.test_code
                  FROM lab_results result
                  JOIN lab_orders order_row ON order_row.id = result.lab_order_id
                                            AND order_row.tenant_id = result.tenant_id
                  WHERE result.id = $1 AND result.tenant_id = $2
                    AND result.fhir_synthetic = true AND order_row.fhir_synthetic = true`
  };
  return queries[resourceType];
}

async function checkClinicalConsent(patientId, tenantId) {
  const result = await pool.query(
    `SELECT 1 FROM consents
     WHERE patient_id = $1 AND tenant_id = $2
       AND consent_type = 'clinical_access' AND granted = true
       AND (expires_at IS NULL OR expires_at > NOW())
     LIMIT 1`,
    [patientId, tenantId]
  );
  if (!result.rows.length) {
    throw httpError(403, 'CONSENT_REQUIRED', 'Patient consent required for clinical access');
  }
}

async function writeAudit(client, { user, requestId, action, resourceType, resourceId, metadata }) {
  await client.query(
    `INSERT INTO audit_events (tenant_id, user_id, action, resource_type, resource_id, metadata, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
    [user.tenant_id, user.id, action, resourceType, resourceId,
      JSON.stringify({ request_id: requestId, ...metadata })]
  );
}

async function assertPatientWriteAccess(req, patientId, client) {
  const allowed = await canAccessPatient(req, patientId, { write: true });
  if (!allowed) throw httpError(403, 'FORBIDDEN', 'Forbidden');
  const patient = await client.query(
    'SELECT id FROM patients WHERE id = $1 AND tenant_id = $2 AND fhir_synthetic = true LIMIT 1',
    [patientId, req.user.tenant_id]
  );
  if (!patient.rows.length) throw resourceNotFound();
}

async function assertAppointmentReferences(req, client, patientId, providerId) {
  await assertPatientWriteAccess(req, patientId, client);
  const provider = await client.query(
    'SELECT id FROM providers WHERE id = $1 AND tenant_id = $2 LIMIT 1',
    [providerId, req.user.tenant_id]
  );
  if (!provider.rows.length) throw resourceNotFound();
}

const fhirController = {
  getResource: async (req, res, next) => {
    try {
      requireLocalSandbox();
      requireTenant(req);
      const type = validateResourceType(req.params.resourceType);
      const id = validateResourceId(req.params.id);
      const result = await pool.query(mapReadQuery(type), [id, req.user.tenant_id]);
      if (!result.rows.length) throw resourceNotFound();
      const row = result.rows[0];
      const allowed = await canAccessPatient(req, type === 'Patient' ? row.id : row.patient_id);
      if (!allowed) throw resourceNotFound();
      if (['doctor', 'nurse'].includes(req.user.role)) {
        await checkClinicalConsent(row.patient_id || row.id, req.user.tenant_id);
      }
      res.type('application/fhir+json').json(toFhir(type, row));
    } catch (error) {
      next(sanitizeError(error));
    }
  },

  importResource: async (req, res, next) => {
    try {
      requireLocalSandbox();
      requireTenant(req);
      const type = validateResourceType(req.params.resourceType);
      const resource = fromFhir(type, req.body);
      const imported = await transaction(async (client) => {
        let result;
        if (type === 'Patient') {
          const columns = resource.id
            ? '(id, tenant_id, first_name, last_name, email, phone, date_of_birth, gender, address, created_by, fhir_synthetic)'
            : '(tenant_id, first_name, last_name, email, phone, date_of_birth, gender, address, created_by, fhir_synthetic)';
          const values = resource.id
            ? [resource.id, req.user.tenant_id, resource.first_name, resource.last_name, resource.email,
              resource.phone, resource.date_of_birth, resource.gender, resource.address, req.user.id, true]
            : [req.user.tenant_id, resource.first_name, resource.last_name, resource.email, resource.phone,
              resource.date_of_birth, resource.gender, resource.address, req.user.id, true];
          const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');
          result = await client.query(
            `INSERT INTO patients ${columns} VALUES (${placeholders}) RETURNING id`,
            values
          );
        } else if (type === 'Appointment') {
          await assertAppointmentReferences(req, client, resource.patient_id, resource.provider_id);
          const columns = resource.id
            ? '(id, tenant_id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes, status, reason, created_by, fhir_synthetic)'
            : '(tenant_id, patient_id, provider_id, appointment_type, scheduled_at, duration_minutes, status, reason, created_by, fhir_synthetic)';
          const values = resource.id
            ? [resource.id, req.user.tenant_id, resource.patient_id, resource.provider_id, resource.appointment_type,
              resource.scheduled_at, resource.duration_minutes, resource.status, resource.reason, req.user.id, true]
            : [req.user.tenant_id, resource.patient_id, resource.provider_id, resource.appointment_type,
              resource.scheduled_at, resource.duration_minutes, resource.status, resource.reason, req.user.id, true];
          result = await client.query(
            `INSERT INTO appointments ${columns}
             VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')} )
             RETURNING id`,
            values
          );
        } else if (type === 'Encounter') {
          await assertAppointmentReferences(req, client, resource.patient_id, resource.provider_id);
          const columns = resource.id
            ? '(id, tenant_id, patient_id, provider_id, encounter_type, scheduled_at, status, reason, created_by, fhir_synthetic)'
            : '(tenant_id, patient_id, provider_id, encounter_type, scheduled_at, status, reason, created_by, fhir_synthetic)';
          const values = resource.id
            ? [resource.id, req.user.tenant_id, resource.patient_id, resource.provider_id, resource.encounter_type,
              resource.scheduled_at, resource.status, resource.reason, req.user.id, true]
            : [req.user.tenant_id, resource.patient_id, resource.provider_id, resource.encounter_type,
              resource.scheduled_at, resource.status, resource.reason, req.user.id, true];
          result = await client.query(
            `INSERT INTO encounters ${columns}
             VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')} )
             RETURNING id`,
            values
          );
        } else {
          await assertPatientWriteAccess(req, resource.patient_id, client);
          const order = await client.query(
            `INSERT INTO lab_orders
               (tenant_id, patient_id, test_name, test_code, status, created_by, fhir_synthetic)
             VALUES ($1, $2, $3, $4, 'completed', $5, true)
             RETURNING id`,
            [req.user.tenant_id, resource.patient_id, resource.test_name, resource.test_code, req.user.id]
          );
          const columns = resource.id
            ? '(id, tenant_id, lab_order_id, patient_id, result_value, unit, resulted_at, created_by, fhir_synthetic)'
            : '(tenant_id, lab_order_id, patient_id, result_value, unit, resulted_at, created_by, fhir_synthetic)';
          const values = resource.id
            ? [resource.id, req.user.tenant_id, order.rows[0].id, resource.patient_id, resource.result_value,
              resource.unit, resource.resulted_at, req.user.id, true]
            : [req.user.tenant_id, order.rows[0].id, resource.patient_id, resource.result_value,
              resource.unit, resource.resulted_at, req.user.id, true];
          result = await client.query(
            `INSERT INTO lab_results ${columns}
             VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')} )
             RETURNING id`,
            values
          );
        }
        const id = result.rows[0].id;
        await writeAudit(client, {
          user: req.user,
          requestId: req.request_id,
          action: 'FHIR_IMPORT',
          resourceType: type.toLowerCase(),
          resourceId: id,
          metadata: { synthetic_sandbox: true }
        });
        return { id };
      });
      res.status(201).json({
        resourceType: type,
        id: imported.id,
        status: 'created',
        sandbox: true,
        request_id: req.request_id
      });
    } catch (error) {
      next(sanitizeError(error));
    }
  },

  createSandboxNotification: async (req, res, next) => {
    try {
      requireLocalSandbox();
      requireTenant(req);
      const { patient_id: patientId, channel, message } = req.body;
      validateResourceId(patientId);
      if (!['email', 'sms'].includes(channel) || typeof message !== 'string' ||
          !message.trim() || message.length > 500) {
        throw httpError(400, 'FHIR_VALIDATION_ERROR', 'Provide a patient_id, email or sms channel, and message up to 500 characters');
      }
      const allowed = await canAccessPatient(req, patientId);
      if (!allowed) throw resourceNotFound();
      const patient = await pool.query(
        'SELECT id FROM patients WHERE id = $1 AND tenant_id = $2 AND fhir_synthetic = true LIMIT 1',
        [patientId, req.user.tenant_id]
      );
      if (!patient.rows.length) throw resourceNotFound();
      const receipt = {
        id: require('uuid').v4(),
        channel,
        patient_id: patientId,
        status: 'simulated',
        message_sent: false,
        created_at: new Date().toISOString()
      };
      await writeAudit(pool, {
        user: req.user,
        requestId: req.request_id,
        action: 'FHIR_SANDBOX_NOTIFICATION',
        resourceType: 'patient',
        resourceId: patientId,
        metadata: { channel, message_sent: false, synthetic_sandbox: true }
      });
      notificationReceipts.push(receipt);
      if (notificationReceipts.length > 100) notificationReceipts.shift();
      res.status(202).json({ data: receipt, request_id: req.request_id });
    } catch (error) {
      next(sanitizeError(error));
    }
  }
};

module.exports = { fhirController, notificationReceipts };
