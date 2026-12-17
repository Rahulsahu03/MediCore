const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const encounterController = require('../controllers/encounters');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('patient_id').optional().isUUID(),
    query('provider_id').optional().isUUID(),
    query('status').optional().isIn(['scheduled', 'arrived', 'in_progress', 'completed', 'cancelled'])
  ],
  validateRequest,
  asyncHandler(encounterController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(encounterController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('doctor', 'nurse', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('provider_id').isUUID(),
    body('appointment_id').optional().isUUID(),
    body('encounter_type').trim().notEmpty().isLength({ max: 50 }),
    body('scheduled_at').isISO8601(),
    body('reason').optional().trim().isLength({ max: 500 })
  ],
  validateRequest,
  asyncHandler(encounterController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('doctor', 'nurse', 'hospital_administrator'),
  [
    param('id').isUUID(),
    body('status').isIn(['arrived', 'in_progress', 'completed', 'cancelled'])
  ],
  validateRequest,
  asyncHandler(encounterController.update)
);

module.exports = router;
