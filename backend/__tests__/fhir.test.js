require('./setup');

const express = require('express');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { fhirController, notificationReceipts } = require('../src/controllers/fhir');
const { toFhir, fromFhir, validateResourceId, validateResourceType } = require('../src/services/fhir');
const { mockQuery } = require('./setup');
const { JWT_SECRET } = require('../src/middleware/auth');
const fhirRoutes = require('../src/routes/fhir');

const uuid = '3b241101-e2bb-4255-8caf-4136c566a962';
const patientId = '4b241101-e2bb-4255-8caf-4136c566a962';
const providerId = '5b241101-e2bb-4255-8caf-4136c566a962';
const tenantId = '6b241101-e2bb-4255-8caf-4136c566a962';

function responseStub() {
  return {
    status: jest.fn().mockReturnThis(),
    type: jest.fn().mockReturnThis(),
    json: jest.fn()
  };
}

describe('FHIR synthetic local sandbox', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
    notificationReceipts.length = 0;
  });

  it('maps all supported local record types to FHIR-shaped resources', () => {
    const mappedPatient = toFhir('Patient', {
      id: uuid, first_name: 'Synthetic', last_name: 'Patient', email: 'patient@example.test',
      phone: '5550100', date_of_birth: '2000-01-02', gender: 'prefer_not_to_say'
    });
    const mappedAppointment = toFhir('Appointment', {
      id: uuid, patient_id: patientId, provider_id: providerId,
      appointment_type: 'checkup', scheduled_at: '2026-12-20T10:00:00Z',
      duration_minutes: 30, status: 'scheduled'
    });
    const mappedEncounter = toFhir('Encounter', {
      id: uuid, patient_id: patientId, provider_id: providerId,
      encounter_type: 'consultation', scheduled_at: '2026-12-20T10:00:00Z', status: 'completed'
    });
    const mappedObservation = toFhir('Observation', {
      id: uuid, patient_id: patientId, test_name: 'Synthetic test', test_code: 'SYN-1',
      result_value: '12.5', unit: 'mg/L', resulted_at: '2026-12-20T10:00:00Z'
    });

    expect(mappedPatient).toMatchObject({ resourceType: 'Patient', id: uuid, gender: 'unknown' });
    expect(mappedAppointment).toMatchObject({ resourceType: 'Appointment', status: 'booked', minutesDuration: 30 });
    expect(mappedEncounter).toMatchObject({ resourceType: 'Encounter', status: 'finished' });
    expect(mappedObservation).toMatchObject({ resourceType: 'Observation', status: 'final', valueQuantity: { value: 12.5 } });
  });

  it('validates resource types, UUID ids, and imported resource types', () => {
    expect(() => validateResourceType('Bundle')).toThrow('Unsupported FHIR resource type');
    expect(() => validateResourceId('not-a-uuid')).toThrow('FHIR resource id must be a UUID');
    expect(() => fromFhir('Patient', { resourceType: 'Observation' })).toThrow('resourceType must match');
    expect(validateResourceType('Observation')).toBe('Observation');
  });

  it('maps supported incoming Patient and Observation resources for local persistence', () => {
    expect(fromFhir('Patient', {
      resourceType: 'Patient',
      id: uuid,
      name: [{ given: ['Synthetic'], family: 'Patient' }],
      telecom: [{ system: 'email', value: 'patient@example.test' }],
      birthDate: '2000-01-02'
    })).toMatchObject({ id: uuid, first_name: 'Synthetic', email: 'patient@example.test' });

    expect(fromFhir('Observation', {
      resourceType: 'Observation',
      status: 'final',
      subject: { reference: `Patient/${patientId}` },
      code: { text: 'Synthetic test', coding: [{ code: 'SYN-1' }] },
      valueQuantity: { value: 12.5, unit: 'mg/L' },
      effectiveDateTime: '2026-12-20T10:00:00Z'
    })).toMatchObject({
      patient_id: patientId, test_name: 'Synthetic test', test_code: 'SYN-1',
      result_value: '12.5', unit: 'mg/L'
    });
  });

  it('maps incoming Appointment and Encounter references only for valid FHIR statuses', () => {
    const appointment = fromFhir('Appointment', {
      resourceType: 'Appointment',
      status: 'booked',
      start: '2026-12-20T10:00:00Z',
      minutesDuration: 30,
      participant: [
        { actor: { reference: `Patient/${patientId}` } },
        { actor: { reference: `Practitioner/${providerId}` } }
      ]
    });
    const encounter = fromFhir('Encounter', {
      resourceType: 'Encounter',
      status: 'finished',
      subject: { reference: `Patient/${patientId}` },
      participant: [{ individual: { reference: `Practitioner/${providerId}` } }],
      period: { start: '2026-12-20T10:00:00Z' },
      type: [{ text: 'consultation' }]
    });

    expect(appointment).toMatchObject({
      patient_id: patientId, provider_id: providerId, status: 'scheduled', duration_minutes: 30
    });
    expect(encounter).toMatchObject({
      patient_id: patientId, provider_id: providerId, status: 'completed', encounter_type: 'consultation'
    });
    expect(() => fromFhir('Appointment', { resourceType: 'Appointment', status: 'unknown' })).toThrow();
  });

  it('exports only within tenant and enforces the patient record check', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: uuid, first_name: 'Synthetic', last_name: 'Patient', email: 'patient@example.test', date_of_birth: '2000-01-02' }]
    });
    const req = {
      params: { resourceType: 'Patient', id: uuid },
      user: { id: 'user-id', role: 'hospital_administrator', tenant_id: tenantId }
    };
    const res = responseStub();

    await fhirController.getResource(req, res, jest.fn());

    expect(mockQuery.mock.calls[0][1]).toEqual([uuid, tenantId]);
    expect(res.type).toHaveBeenCalledWith('application/fhir+json');
    expect(res.json.mock.calls[0][0]).toMatchObject({ resourceType: 'Patient', id: uuid });
  });

  it('does not expose a synthetic Patient resource to a different patient account', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ id: uuid, first_name: 'Synthetic', last_name: 'Patient', email: 'patient@example.test' }]
      })
      .mockResolvedValueOnce({ rows: [] });
    const req = {
      params: { resourceType: 'Patient', id: uuid },
      user: { id: 'another-patient', role: 'patient', tenant_id: tenantId }
    };
    const res = responseStub();
    const next = jest.fn();

    await fhirController.getResource(req, res, next);

    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(res.json).not.toHaveBeenCalled();
    expect(mockQuery.mock.calls[1][1]).toEqual([uuid, 'another-patient', tenantId]);
  });

  it('imports and audits a synthetic Patient in the authenticated tenant', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: uuid }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const req = {
      params: { resourceType: 'Patient' },
      body: {
        resourceType: 'Patient',
        id: uuid,
        name: [{ given: ['Synthetic'], family: 'Patient' }],
        telecom: [{ system: 'email', value: 'patient@example.test' }],
        birthDate: '2000-01-02'
      },
      user: { id: 'user-id', role: 'hospital_administrator', tenant_id: tenantId },
      request_id: 'request-1'
    };
    const res = responseStub();
    const next = jest.fn();

    await fhirController.importResource(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0]).toMatchObject({ resourceType: 'Patient', id: uuid, sandbox: true });
    expect(mockQuery.mock.calls[1][1][1]).toBe(tenantId);
    expect(mockQuery.mock.calls[2][1][0]).toBe(tenantId);
    expect(mockQuery.mock.calls[2][1][2]).toBe('FHIR_IMPORT');
    expect(mockQuery.mock.calls[1][0]).toContain('fhir_synthetic');
    expect(mockQuery.mock.calls[1][1][10]).toBe(true);
  });

  it('imports synthetic Appointment, Encounter, and Observation records with tenant-scoped references', async () => {
    const cases = [
      {
        type: 'Appointment',
        resource: {
          resourceType: 'Appointment',
          status: 'booked',
          start: '2026-12-20T10:00:00Z',
          participant: [
            { actor: { reference: `Patient/${patientId}` } },
            { actor: { reference: `Practitioner/${providerId}` } }
          ]
        },
        table: 'appointments',
        rows: [[], [{ id: patientId }], [{ id: providerId }], [{ id: uuid }], [], []]
      },
      {
        type: 'Encounter',
        resource: {
          resourceType: 'Encounter',
          status: 'planned',
          subject: { reference: `Patient/${patientId}` },
          participant: [{ individual: { reference: `Practitioner/${providerId}` } }],
          period: { start: '2026-12-20T10:00:00Z' }
        },
        table: 'encounters',
        rows: [[], [{ id: patientId }], [{ id: providerId }], [{ id: uuid }], [], []]
      },
      {
        type: 'Observation',
        resource: {
          resourceType: 'Observation',
          status: 'final',
          subject: { reference: `Patient/${patientId}` },
          code: { text: 'Synthetic test' },
          valueString: 'Synthetic result',
          effectiveDateTime: '2026-12-20T10:00:00Z'
        },
        table: 'lab_results',
        rows: [[], [{ id: patientId }], [{ id: 'lab-order-id' }], [{ id: uuid }], [], []]
      }
    ];

    for (const testCase of cases) {
      mockQuery.mockReset();
      testCase.rows.forEach((rows) => mockQuery.mockResolvedValueOnce({ rows }));
      const req = {
        params: { resourceType: testCase.type },
        body: testCase.resource,
        user: { id: 'user-id', role: 'hospital_administrator', tenant_id: tenantId },
        request_id: 'request-import'
      };
      const res = responseStub();
      const next = jest.fn();

      await fhirController.importResource(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      const recordInsert = mockQuery.mock.calls.find(([sql]) => sql.includes(`INSERT INTO ${testCase.table}`));
      expect(recordInsert[0]).toContain('fhir_synthetic');
      expect(mockQuery.mock.calls.some(([, values]) =>
        Array.isArray(values) && values[0] === tenantId && values[2] === 'FHIR_IMPORT'
      )).toBe(true);
    }
  });

  it('returns a sandbox-only notification receipt and never reports a real message sent', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: patientId }] })
      .mockResolvedValueOnce({ rows: [] });
    const req = {
      body: { patient_id: patientId, channel: 'sms', message: 'Synthetic reminder' },
      user: { id: 'user-id', role: 'hospital_administrator', tenant_id: tenantId },
      request_id: 'request-2'
    };
    const res = responseStub();
    const next = jest.fn();

    await fhirController.createSandboxNotification(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(202);
    expect(res.json.mock.calls[0][0].data).toMatchObject({
      channel: 'sms', status: 'simulated', message_sent: false, patient_id: patientId
    });
    expect(mockQuery.mock.calls[0][1]).toEqual([patientId, tenantId]);
    expect(mockQuery.mock.calls[1][1][2]).toBe('FHIR_SANDBOX_NOTIFICATION');
    expect(notificationReceipts).toHaveLength(1);
  });

  it('requires authentication on the FHIR routes', async () => {
    const app = express();
    app.use('/fhir', fhirRoutes);
    app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ code: error.code }));

    const response = await request(app).get(`/fhir/Patient/${uuid}`);

    expect(response.status).toBe(401);
  });

  it('accepts FHIR JSON media type for an authenticated local import', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: uuid }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const app = express();
    app.use('/fhir', fhirRoutes);
    app.use((error, req, res, next) => res.status(error.statusCode || 500).json({ code: error.code }));
    const token = jwt.sign({
      sub: 'user-id',
      role: 'hospital_administrator',
      tenant_id: tenantId
    }, JWT_SECRET);

    const response = await request(app)
      .post('/fhir/Patient')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/fhir+json')
      .send({
        resourceType: 'Patient',
        id: uuid,
        name: [{ given: ['Synthetic'], family: 'Patient' }],
        telecom: [{ system: 'email', value: 'patient@example.test' }],
        birthDate: '2000-01-02'
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ resourceType: 'Patient', id: uuid, sandbox: true });
  });

  it('disables the FHIR sandbox in production before reading records', async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const next = jest.fn();
    try {
      await fhirController.getResource({
        params: { resourceType: 'Patient', id: uuid },
        user: { id: 'user-id', role: 'hospital_administrator', tenant_id: tenantId }
      }, responseStub(), next);
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }

    expect(mockQuery).not.toHaveBeenCalled();
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });
});
