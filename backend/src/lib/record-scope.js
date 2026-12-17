function buildRecordScope(req, alias, {
  patientColumn = 'patient_id',
  providerColumn,
  encounterColumn,
  labOrderColumn,
  requireConsent = false
} = {}) {
  const { id: userId, role, tenant_id: tenantId } = req.user;
  if (!tenantId) return { where: 'FALSE', params: [], nextIndex: 1 };

  const predicates = [`${alias}.tenant_id = $1`];
  const params = [tenantId];

  if (role === 'patient') {
    params.push(userId);
    predicates.push(
      `${alias}.${patientColumn} IN (SELECT id FROM patients WHERE user_id = $2 AND tenant_id = $1)`
    );
  } else if (['doctor', 'nurse'].includes(role)) {
    params.push(userId);
    if (providerColumn) {
      predicates.push(
        `${alias}.${providerColumn} IN (SELECT id FROM providers WHERE user_id = $2 AND tenant_id = $1)`
      );
    } else if (encounterColumn) {
      predicates.push(
        `EXISTS (
          SELECT 1 FROM encounters scoped_encounter
          JOIN providers scoped_provider
            ON scoped_provider.id = scoped_encounter.provider_id
           AND scoped_provider.tenant_id = scoped_encounter.tenant_id
          WHERE scoped_encounter.id = ${alias}.${encounterColumn}
            AND scoped_encounter.patient_id = ${alias}.${patientColumn}
            AND scoped_encounter.tenant_id = $1
            AND scoped_provider.user_id = $2
        )`
      );
    } else if (labOrderColumn) {
      predicates.push(
        `EXISTS (
          SELECT 1 FROM lab_orders scoped_order
          JOIN encounters scoped_encounter
            ON scoped_encounter.id = scoped_order.encounter_id
           AND scoped_encounter.tenant_id = scoped_order.tenant_id
          JOIN providers scoped_provider
            ON scoped_provider.id = scoped_encounter.provider_id
           AND scoped_provider.tenant_id = scoped_encounter.tenant_id
          WHERE scoped_order.id = ${alias}.${labOrderColumn}
            AND scoped_order.patient_id = ${alias}.${patientColumn}
            AND scoped_order.tenant_id = $1
            AND scoped_provider.user_id = $2
        )`
      );
    } else {
      predicates.push(
        `EXISTS (
          SELECT 1 FROM encounters scoped_encounter
          JOIN providers scoped_provider
            ON scoped_provider.id = scoped_encounter.provider_id
           AND scoped_provider.tenant_id = scoped_encounter.tenant_id
          WHERE scoped_encounter.patient_id = ${alias}.${patientColumn}
            AND scoped_encounter.tenant_id = $1
            AND scoped_provider.user_id = $2
        )`
      );
    }

    if (requireConsent) {
      predicates.push(
        `EXISTS (
          SELECT 1 FROM consents scoped_consent
          WHERE scoped_consent.patient_id = ${alias}.${patientColumn}
            AND scoped_consent.tenant_id = $1
            AND scoped_consent.consent_type = 'clinical_access'
            AND scoped_consent.granted = true
            AND (scoped_consent.expires_at IS NULL OR scoped_consent.expires_at > NOW())
        )`
      );
    }
  }

  return { where: predicates.join(' AND '), params, nextIndex: params.length + 1 };
}

module.exports = { buildRecordScope };
