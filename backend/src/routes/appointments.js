const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const appointmentController = require('../controllers/appointments');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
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
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('receptionist', 'doctor', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('provider_id').isUUID(),
    body('appointment_type').trim().notEmpty().isLength({ max: 50 }),
    body('scheduled_at').isISO8601(),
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
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.update)
);

router.post(
  '/:id/cancel',
  authMiddleware,
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(appointmentController.cancel)
);

module.exports = router;
