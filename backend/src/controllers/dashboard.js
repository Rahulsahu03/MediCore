const { pool } = require('../lib/db');
const { asyncHandler } = require('../middleware/async-handler');
const { buildRecordScope } = require('../lib/record-scope');

const PATIENT_ROLES = ['patient', 'doctor', 'nurse', 'receptionist', 'billing_officer', 'hospital_administrator'];
const APPOINTMENT_ROLES = ['patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'];
const PROVIDER_ROLES = ['doctor', 'nurse', 'receptionist', 'hospital_administrator'];
const BILLING_ROLES = ['billing_officer', 'hospital_administrator'];

const dashboardController = {
  overview: asyncHandler(async (req, res) => {
    const { tenant_id: tenantId, role } = req.user;
    const date = req.query.date || new Date().toISOString().slice(0, 10);
    const timezone = req.query.timezone || 'UTC';

    const patientCount = PATIENT_ROLES.includes(role)
      ? (() => {
        const scope = buildRecordScope(req, 'patient', {
          patientColumn: 'id',
          requireConsent: ['doctor', 'nurse'].includes(role),
        });
        return pool.query(
          `SELECT COUNT(*) AS total FROM patients patient WHERE ${scope.where}`,
          scope.params
        );
      })()
      : Promise.resolve(null);

    const appointmentCounts = APPOINTMENT_ROLES.includes(role)
      ? (() => {
        const scope = buildRecordScope(req, 'appointment', { providerColumn: 'provider_id' });
        const dateIndex = scope.nextIndex;
        const timezoneIndex = dateIndex + 1;
        return pool.query(
          `SELECT
             COUNT(*) FILTER (
               WHERE appointment.scheduled_at >= ($${dateIndex}::date::timestamp AT TIME ZONE $${timezoneIndex})
                 AND appointment.scheduled_at < (($${dateIndex}::date + 1)::timestamp AT TIME ZONE $${timezoneIndex})
             ) AS today_total,
             COUNT(*) FILTER (
               WHERE appointment.status = 'scheduled' AND appointment.scheduled_at >= NOW()
             ) AS upcoming_total
           FROM appointments appointment
           WHERE ${scope.where}`,
          [...scope.params, date, timezone]
        );
      })()
      : Promise.resolve(null);

    const providerCount = PROVIDER_ROLES.includes(role)
      ? pool.query(
        'SELECT COUNT(*) AS total FROM providers WHERE tenant_id = $1 AND is_active = true',
        [tenantId]
      )
      : Promise.resolve(null);

    const pendingBilling = BILLING_ROLES.includes(role)
      ? pool.query(
        `SELECT COALESCE(SUM(total_amount) FILTER (WHERE status NOT IN ('paid', 'voided')), 0) AS pending
         FROM invoices WHERE tenant_id = $1`,
        [tenantId]
      )
      : Promise.resolve(null);

    const [patients, appointments, providers, billing] = await Promise.all([
      patientCount,
      appointmentCounts,
      providerCount,
      pendingBilling,
    ]);

    res.json({
      data: {
        patients: patients ? { total: Number(patients.rows[0].total) } : null,
        appointments: appointments
          ? {
            today: Number(appointments.rows[0].today_total),
            upcoming: Number(appointments.rows[0].upcoming_total),
          }
          : null,
        providers: providers ? { active: Number(providers.rows[0].total) } : null,
        billing: billing ? { pending: Number(billing.rows[0].pending) } : null,
      },
      request_id: req.request_id,
    });
  }),
};

module.exports = dashboardController;
module.exports.dashboardController = dashboardController;
