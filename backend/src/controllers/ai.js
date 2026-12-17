const { asyncHandler } = require('../middleware/async-handler');
const { pool } = require('../lib/db');
const { canAccessPatient } = require('../middleware/record-level-auth');
const { auditLog } = require('../services/audit-service');
const aiService = require('../services/ai-service');

async function loadAuthorizedContext(req, patientId) {
  const { id: userId, role, tenant_id: tenantId } = req.user;
  if (!(await canAccessPatient(req, patientId))) {
    const err = new Error('You are not authorized to access this patient.');
    err.statusCode = 403;
    err.code = 'FORBIDDEN';
    throw err;
  }

  const consents = await pool.query(
    `SELECT consent_type FROM consents
     WHERE patient_id = $1 AND tenant_id = $2 AND granted = true
       AND (expires_at IS NULL OR expires_at > NOW())`,
    [patientId, tenantId]
  );
  const activeConsents = new Set(consents.rows.map((consent) => consent.consent_type));
  if (['doctor', 'nurse'].includes(role) && !activeConsents.has('clinical_access')) {
    const err = new Error('Active clinical access consent is required.');
    err.statusCode = 403;
    err.code = 'CONSENT_REQUIRED';
    throw err;
  }
  if (process.env.AI_PROVIDER === 'openai-compatible' && !activeConsents.has('ai_processing')) {
    const err = new Error('Patient consent for external AI processing is required.');
    err.statusCode = 403;
    err.code = 'AI_CONSENT_REQUIRED';
    throw err;
  }

  const [results, appointments] = await Promise.all([
    pool.query(
      `SELECT id, result_value, unit, reference_range, is_abnormal, resulted_at
       FROM lab_results WHERE patient_id = $1 AND tenant_id = $2
       ORDER BY resulted_at DESC LIMIT 5`,
      [patientId, tenantId]
    ),
    pool.query(
      `SELECT id, appointment_type, scheduled_at, status
       FROM appointments WHERE patient_id = $1 AND tenant_id = $2
       ORDER BY scheduled_at DESC LIMIT 5`,
      [patientId, tenantId]
    ),
  ])
  const records = [
    ...results.rows.map((record) => ({ type: 'lab_result', id: record.id })),
    ...appointments.rows.map((record) => ({ type: 'appointment', id: record.id })),
  ]
  const context = [
    ...results.rows.map((record) => `Lab result ${record.id}: value=${record.result_value}; unit=${record.unit || 'not recorded'}; reference range=${record.reference_range || 'not recorded'}; flagged abnormal=${record.is_abnormal}; resulted=${record.resulted_at}.`),
    ...appointments.rows.map((record) => `Appointment ${record.id}: type=${record.appointment_type}; time=${record.scheduled_at}; status=${record.status}.`),
  ].join('\n').slice(0, 4000)

  await auditLog(pool, {
    user_id: userId,
    action: 'AI_CONTEXT_ACCESS',
    resource_type: 'patient',
    resource_id: patientId,
    metadata: { request_id: req.request_id, source_count: records.length },
  })

  return { context, sources: records }
}

const aiController = {
  ask: asyncHandler(async (req, res) => {
    const { question, patient_id, conversation_id } = req.body;
    const user = req.user;
    const authorizedContext = patient_id
      ? await loadAuthorizedContext(req, patient_id)
      : { context: '', sources: [] };

    const result = await aiService.ask({
      question,
      context: authorizedContext.context,
      sources: authorizedContext.sources,
      conversation_id,
      user_id: user.id,
      tenant_id: user.tenant_id,
      scope_id: patient_id || null,
      user_role: user.role,
      request_id: req.request_id
    });

    res.json({ data: result, request_id: req.request_id });
  }),

  listConversations: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const result = await aiService.listConversations({
      user_id: req.user.id,
      tenant_id: req.user.tenant_id,
      page,
      limit,
    });
    res.json({ data: result.rows, meta: { total: result.total, page, limit }, request_id: req.request_id });
  }),

  feedback: asyncHandler(async (req, res) => {
    const result = await aiService.recordFeedback({
      conversation_id: req.body.conversation_id,
      user_id: req.user.id,
      tenant_id: req.user.tenant_id,
      helpful: req.body.helpful,
      correction: req.body.correction || '',
    });
    await auditLog(pool, {
      user_id: req.user.id,
      action: 'AI_FEEDBACK',
      resource_type: 'ai_conversation',
      metadata: { ...result, request_id: req.request_id },
    });
    res.json({ data: result, request_id: req.request_id });
  }),

  health: asyncHandler(async (req, res) => {
    const health = await aiService.health();
    res.json({ ...health, request_id: req.request_id });
  })
};

module.exports = aiController;
module.exports.aiController = aiController;
