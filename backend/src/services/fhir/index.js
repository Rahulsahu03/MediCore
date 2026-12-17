const { validate: isUuid } = require('uuid');

const RESOURCE_TYPES = new Set(['Patient', 'Appointment', 'Encounter', 'Observation']);
const RESOURCE_ID_PATTERN = /^[A-Za-z0-9.-]{1,64}$/;

function validationError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = 'FHIR_VALIDATION_ERROR';
  return error;
}

function validateResourceType(resourceType) {
  if (!RESOURCE_TYPES.has(resourceType)) {
    throw validationError('Unsupported FHIR resource type');
  }
  return resourceType;
}

function validateResourceId(id) {
  if (typeof id !== 'string' || !RESOURCE_ID_PATTERN.test(id) || !isUuid(id)) {
    throw validationError('FHIR resource id must be a UUID in this local sandbox');
  }
  return id;
}

function isValidDateTime(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
      Number.isNaN(Date.parse(value))) {
    return false;
  }
  const date = value.slice(0, 10);
  return new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
}

function reference(type, id) {
  return id ? { reference: `${type}/${id}` } : undefined;
}

function mapPatient(row) {
  const validGenders = ['male', 'female', 'other'];
  return {
    resourceType: 'Patient',
    id: row.id,
    active: true,
    name: [{ use: 'official', family: row.last_name, given: [row.first_name] }],
    telecom: [
      row.phone && { system: 'phone', value: row.phone },
      row.email && { system: 'email', value: row.email }
    ].filter(Boolean),
    gender: validGenders.includes(row.gender) ? row.gender : 'unknown',
    birthDate: row.date_of_birth && new Date(row.date_of_birth).toISOString().slice(0, 10),
    address: row.address ? [{ text: row.address }] : undefined
  };
}

function mapAppointment(row) {
  const status = {
    scheduled: 'booked',
    checked_in: 'arrived',
    in_progress: 'arrived',
    completed: 'fulfilled',
    cancelled: 'cancelled',
    no_show: 'noshow'
  }[row.status] || 'proposed';
  return {
    resourceType: 'Appointment',
    id: row.id,
    status,
    description: row.reason || row.appointment_type,
    start: row.scheduled_at && new Date(row.scheduled_at).toISOString(),
    minutesDuration: row.duration_minutes,
    appointmentType: { text: row.appointment_type },
    participant: [
      { actor: reference('Patient', row.patient_id), status: 'accepted' },
      { actor: reference('Practitioner', row.provider_id), status: 'accepted' }
    ]
  };
}

function mapEncounter(row) {
  const status = {
    scheduled: 'planned',
    arrived: 'arrived',
    in_progress: 'in-progress',
    completed: 'finished',
    cancelled: 'cancelled'
  }[row.status] || 'unknown';
  return {
    resourceType: 'Encounter',
    id: row.id,
    status,
    class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'AMB', display: 'ambulatory' },
    subject: reference('Patient', row.patient_id),
    participant: row.provider_id ? [{ individual: reference('Practitioner', row.provider_id) }] : undefined,
    period: row.scheduled_at ? { start: new Date(row.scheduled_at).toISOString() } : undefined,
    reasonCode: row.reason ? [{ text: row.reason }] : undefined,
    type: [{ text: row.encounter_type }]
  };
}

function mapObservation(row) {
  const numericValue = row.result_value !== null && row.result_value !== '' ? Number(row.result_value) : NaN;
  const value = Number.isFinite(numericValue)
    ? { valueQuantity: { value: numericValue, unit: row.unit || undefined } }
    : { valueString: row.result_value };
  return {
    resourceType: 'Observation',
    id: row.id,
    status: 'final',
    category: [{ text: 'laboratory' }],
    code: { text: row.test_name || row.test_code, coding: row.test_code ? [{ code: row.test_code }] : undefined },
    subject: reference('Patient', row.patient_id),
    effectiveDateTime: row.resulted_at && new Date(row.resulted_at).toISOString(),
    ...value
  };
}

function toFhir(resourceType, row) {
  validateResourceType(resourceType);
  if (!row || !isUuid(row.id)) {
    throw validationError('FHIR resource id must be a UUID in this local sandbox');
  }
  return {
    Patient: mapPatient,
    Appointment: mapAppointment,
    Encounter: mapEncounter,
    Observation: mapObservation
  }[resourceType](row);
}

function getReferenceId(referenceValue, expectedType) {
  if (typeof referenceValue !== 'string') return undefined;
  const match = new RegExp(`^${expectedType}/([A-Za-z0-9.-]{1,64})$`).exec(referenceValue);
  if (!match) return undefined;
  return validateResourceId(match[1]);
}

function readName(resource) {
  const name = Array.isArray(resource.name) ? resource.name[0] : null;
  const given = name && Array.isArray(name.given) ? name.given[0] : null;
  if (!name || typeof name.family !== 'string' || !name.family.trim() || typeof given !== 'string' || !given.trim()) {
    throw validationError('Patient requires a given and family name');
  }
  return { first_name: given.trim(), last_name: name.family.trim() };
}

function readTelecom(resource, system) {
  const entry = Array.isArray(resource.telecom) && resource.telecom.find((item) => item.system === system);
  return entry && typeof entry.value === 'string' ? entry.value.trim() : null;
}

function fromFhir(resourceType, resource) {
  validateResourceType(resourceType);
  if (!resource || typeof resource !== 'object' || Array.isArray(resource) || resource.resourceType !== resourceType) {
    throw validationError('FHIR resourceType must match the requested resource type');
  }
  const id = resource.id === undefined ? undefined : validateResourceId(resource.id);

  if (resourceType === 'Patient') {
    const name = readName(resource);
    if (typeof resource.birthDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(resource.birthDate) ||
        Number.isNaN(Date.parse(`${resource.birthDate}T00:00:00Z`)) ||
        new Date(`${resource.birthDate}T00:00:00Z`).toISOString().slice(0, 10) !== resource.birthDate) {
      throw validationError('Patient requires a valid birthDate');
    }
    if (resource.gender !== undefined && !['male', 'female', 'other', 'unknown'].includes(resource.gender)) {
      throw validationError('Patient gender must be male, female, other, or unknown');
    }
    const email = readTelecom(resource, 'email');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw validationError('Patient requires a valid email address for this local sandbox');
    }
    return {
      id,
      ...name,
      email,
      phone: readTelecom(resource, 'phone'),
      date_of_birth: resource.birthDate,
      gender: ['male', 'female', 'other'].includes(resource.gender) ? resource.gender : 'prefer_not_to_say',
      address: Array.isArray(resource.address) && resource.address[0]
        ? (resource.address[0].text || null)
        : null
    };
  }

  if (resourceType === 'Appointment') {
    const participants = Array.isArray(resource.participant) ? resource.participant : [];
    const patientParticipant = participants.find((item) => item.actor &&
      typeof item.actor.reference === 'string' && item.actor.reference.startsWith('Patient/'));
    const providerParticipant = participants.find((item) => item.actor &&
      typeof item.actor.reference === 'string' && item.actor.reference.startsWith('Practitioner/'));
    const patientId = patientParticipant && getReferenceId(patientParticipant.actor.reference, 'Patient');
    const providerId = providerParticipant && getReferenceId(providerParticipant.actor.reference, 'Practitioner');
    if (!patientId || !providerId) throw validationError('Appointment requires Patient and Practitioner participants');
    if (!isValidDateTime(resource.start)) {
      throw validationError('Appointment requires a valid start time');
    }
    const status = {
      proposed: 'scheduled', pending: 'scheduled', booked: 'scheduled', arrived: 'checked_in',
      fulfilled: 'completed', cancelled: 'cancelled', noshow: 'no_show'
    }[resource.status];
    if (!status) throw validationError('Unsupported Appointment status');
    const duration = resource.minutesDuration === undefined ? 30 : Number(resource.minutesDuration);
    if (!Number.isInteger(duration) || duration < 15 || duration > 480) {
      throw validationError('Appointment minutesDuration must be between 15 and 480');
    }
    return {
      id,
      patient_id: patientId,
      provider_id: providerId,
      appointment_type: resource.appointmentType && typeof resource.appointmentType.text === 'string' &&
        resource.appointmentType.text.trim()
        ? resource.appointmentType.text.slice(0, 50)
        : 'consultation',
      scheduled_at: resource.start,
      duration_minutes: duration,
      status,
      reason: typeof resource.description === 'string' ? resource.description.slice(0, 500) : null
    };
  }

  if (resourceType === 'Encounter') {
    const patientId = resource.subject && getReferenceId(resource.subject.reference, 'Patient');
    const participant = Array.isArray(resource.participant) && resource.participant.find((item) => item.individual);
    const providerId = participant && getReferenceId(participant.individual.reference, 'Practitioner');
    const status = {
      planned: 'scheduled', arrived: 'arrived', 'in-progress': 'in_progress',
      finished: 'completed', cancelled: 'cancelled'
    }[resource.status];
    const scheduledAt = resource.period && resource.period.start;
    const encounterType = Array.isArray(resource.type) && resource.type[0] && resource.type[0].text;
    if (!patientId || !providerId || !status || !isValidDateTime(scheduledAt)) {
      throw validationError('Encounter requires valid status, Patient, Practitioner, and period.start');
    }
    return {
      id,
      patient_id: patientId,
      provider_id: providerId,
      encounter_type: typeof encounterType === 'string' && encounterType.trim() ? encounterType.slice(0, 50) : 'visit',
      scheduled_at: scheduledAt,
      status,
      reason: Array.isArray(resource.reasonCode) && resource.reasonCode[0]
        ? String(resource.reasonCode[0].text || '').slice(0, 500)
        : null
    };
  }

  const patientId = resource.subject && getReferenceId(resource.subject.reference, 'Patient');
  const code = resource.code && (
    resource.code.text ||
    (Array.isArray(resource.code.coding) && resource.code.coding[0] && resource.code.coding[0].display) ||
    (Array.isArray(resource.code.coding) && resource.code.coding[0] && resource.code.coding[0].code)
  );
  const hasQuantity = Boolean(resource.valueQuantity);
  const hasString = typeof resource.valueString === 'string';
  const quantityValue = hasQuantity && resource.valueQuantity.value;
  const validValue =
    (hasQuantity && !hasString && typeof quantityValue === 'number' && Number.isFinite(quantityValue)) ||
    (!hasQuantity && hasString && resource.valueString.length <= 1000);
  const resultValue = hasQuantity ? String(quantityValue) : resource.valueString;
  const effective = resource.effectiveDateTime;
  const testCode = resource.code && Array.isArray(resource.code.coding) && resource.code.coding[0]
    ? resource.code.coding[0].code
    : null;
  if (!patientId || typeof code !== 'string' || !code.trim() || !validValue ||
      !isValidDateTime(effective) ||
      !['final', 'amended', 'corrected'].includes(resource.status)) {
    throw validationError('Observation requires Patient, code, result value, and effectiveDateTime');
  }
  return {
    id,
    patient_id: patientId,
    test_name: String(code).slice(0, 200),
    test_code: typeof testCode === 'string' ? testCode.slice(0, 50) : 'local',
    result_value: String(resultValue).slice(0, 1000),
    unit: resource.valueQuantity && typeof resource.valueQuantity.unit === 'string'
      ? resource.valueQuantity.unit.slice(0, 50)
      : null,
    resulted_at: effective
  };
}

module.exports = {
  RESOURCE_TYPES,
  validateResourceType,
  validateResourceId,
  isValidDateTime,
  fromFhir,
  toFhir
};
