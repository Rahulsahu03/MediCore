const { buildRecordScope } = require('../src/lib/record-scope');

describe('buildRecordScope', () => {
  it('limits patient reads to the authenticated patient record and tenant', () => {
    const scope = buildRecordScope(
      { user: { id: 'user-1', role: 'patient', tenant_id: 'tenant-1' } },
      'record'
    );

    expect(scope.params).toEqual(['tenant-1', 'user-1']);
    expect(scope.where).toContain('record.tenant_id = $1');
    expect(scope.where).toContain('user_id = $2 AND tenant_id = $1');
  });

  it('limits clinician reads to assigned encounters and active clinical consent', () => {
    const scope = buildRecordScope(
      { user: { id: 'doctor-1', role: 'doctor', tenant_id: 'tenant-1' } },
      'record',
      { encounterColumn: 'encounter_id', requireConsent: true }
    );

    expect(scope.where).toContain('scoped_encounter.id = record.encounter_id');
    expect(scope.where).toContain('scoped_provider.user_id = $2');
    expect(scope.where).toContain("scoped_consent.consent_type = 'clinical_access'");
  });

  it('fails closed when the caller has no tenant', () => {
    expect(buildRecordScope(
      { user: { id: 'admin-1', role: 'hospital_administrator' } },
      'record'
    )).toEqual({ where: 'FALSE', params: [], nextIndex: 1 });
  });
});
