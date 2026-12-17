const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const appointmentController = require('../controllers/appointments');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/availability',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [
    query('provider_id').isUUID(),
    query('date').isISO8601({ strict: true, strictSeparator: true }),
    query('duration_minutes').optional().isInt({ min: 15, max: 480 }).toInt(),
  ],
  validateRequest,
  asyncHandler(appointmentController.availability)
);

router.post(
  '/availability',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [
    body('provider_id').isUUID(),
    body('day_of_week').isInt({ min: 0, max: 6 }).toInt(),
    body('start_time').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
    body('end_time').matches(/^([01]\d|2[0-3]):[0-5]\d$/)
      .custom((endTime, { req }) => endTime > req.body.start_time),
    body('timezone').trim().notEmpty().isLength({ max: 64 }).custom((timezone) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        return true;
      } catch {
        throw new Error('A valid IANA timezone is required.');
      }
    }),
  ],
  validateRequest,
  asyncHandler(appointmentController.createAvailability)
);

router.get(
  '/availability/schedules',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [query('provider_id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.listAvailabilitySchedules)
);

router.delete(
  '/availability/:id',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.deleteAvailability)
);

router.get(
  '/waitlist',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  asyncHandler(appointmentController.listWaitlist)
);

router.post(
  '/waitlist',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [
    body('patient_id').if((value, { req }) => req.user.role !== 'patient').isUUID(),
    body('provider_id').optional().isUUID(),
    body('appointment_type').trim().notEmpty().isLength({ max: 50 }),
    body('requested_date').isISO8601({ strict: true, strictSeparator: true }),
    body('time_preference').optional().isIn(['any', 'morning', 'afternoon', 'evening']),
  ],
  validateRequest,
  asyncHandler(appointmentController.joinWaitlist)
);

router.put(
  '/waitlist/:id',
  authMiddleware,
  authorizeRoles('receptionist', 'hospital_administrator'),
  [
    param('id').isUUID(),
    body('status').isIn(['contacted', 'booked']),
    body('appointment_id').if((value, { req }) => req.body.status === 'booked').isUUID(),
  ],
  validateRequest,
  asyncHandler(appointmentController.updateWaitlist)
);

router.post(
  '/waitlist/:id/cancel',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.cancelWaitlist)
);

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('provider_id').optional().isUUID(),
    query('patient_id').optional().isUUID(),
    query('status').optional().isIn(['scheduled', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show']),
    query('date_from').optional().isISO8601(),
    query('date_to').optional().isISO8601()
  ],
  validateRequest,
  asyncHandler(appointmentController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'receptionist', 'doctor', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('provider_id').isUUID(),
    body('appointment_type').trim().notEmpty().isLength({ max: 50 }),
    body('scheduled_at').isISO8601().custom((value) => /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)),
    body('duration_minutes').optional().isInt({ min: 15, max: 480 }).toInt(),
    body('reason').optional().trim().isLength({ max: 500 }),
    body('idempotency_key').optional().trim().isLength({ min: 1, max: 128 })
  ],
  validateRequest,
  asyncHandler(appointmentController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [
    param('id').isUUID(),
    body('status').isIn(['checked_in', 'in_progress', 'completed', 'cancelled', 'no_show'])
  ],
  validateRequest,
  asyncHandler(appointmentController.update)
);

router.post(
  '/:id/cancel',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.cancel)
);

module.exports = router;
