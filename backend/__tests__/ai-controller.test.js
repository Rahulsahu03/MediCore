jest.mock('../src/lib/db', () => ({ pool: { query: jest.fn() } }));
jest.mock('../src/middleware/record-level-auth', () => ({ canAccessPatient: jest.fn() }));
jest.mock('../src/services/audit-service', () => ({ auditLog: jest.fn() }));
jest.mock('../src/services/ai-service', () => ({ ask: jest.fn(), listConversations: jest.fn(), recordFeedback: jest.fn(), health: jest.fn() }));

const { pool } = require('../src/lib/db');
const { canAccessPatient } = require('../src/middleware/record-level-auth');
const { auditLog } = require('../src/services/audit-service');
const aiService = require('../src/services/ai-service');
const { aiController } = require('../src/controllers/ai');

describe('AI controller authorization boundaries', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('builds patient context from authorized server records, not caller-supplied context', async () => {
    canAccessPatient.mockResolvedValue(true);
    pool.query
      .mockResolvedValueOnce({ rows: [{ consent_type: 'clinical_access' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'result-1', result_value: '5.2', unit: 'mmol/L', is_abnormal: false }] })
      .mockResolvedValueOnce({ rows: [{ id: 'appointment-1', appointment_type: 'checkup', status: 'scheduled' }] });
    aiService.ask.mockResolvedValue({ answer: 'Summary', sources: [] });

    const req = {
      body: { question: 'Summarize my record', patient_id: 'patient-1', context: 'forged context' },
      user: { id: 'doctor-1', tenant_id: 'tenant-1', role: 'doctor' },
      request_id: 'request-1',
    };
    const res = { json: jest.fn() };

    await aiController.ask(req, res);

    const call = aiService.ask.mock.calls[0][0];
    expect(call.context).toContain('Lab result result-1');
    expect(call.context).not.toContain('forged context');
    expect(call.sources).toEqual([
      { type: 'lab_result', id: 'result-1' },
      { type: 'appointment', id: 'appointment-1' },
    ]);
    expect(auditLog).toHaveBeenCalledWith(pool, expect.objectContaining({ action: 'AI_CONTEXT_ACCESS' }));
  });

  it('does not load patient data when the caller fails record authorization', async () => {
    canAccessPatient.mockResolvedValue(false);
    const next = jest.fn();

    await aiController.ask({
      body: { question: 'Summarize this record', patient_id: 'patient-1' },
      user: { id: 'doctor-1', tenant_id: 'tenant-1', role: 'doctor' },
      request_id: 'request-1',
    }, { json: jest.fn() }, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'FORBIDDEN' }));
    expect(pool.query).not.toHaveBeenCalled();
    expect(aiService.ask).not.toHaveBeenCalled();
  });
});
