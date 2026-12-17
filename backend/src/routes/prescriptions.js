const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const prescriptionController = require('../controllers/prescriptions');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('patient_id').optional().isUUID(),
    query('encounter_id').optional().isUUID(),
    query('status').optional().isIn(['active', 'completed', 'cancelled', 'discontinued'])
  ],
  validateRequest,
  asyncHandler(prescriptionController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(prescriptionController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('doctor', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('encounter_id').isUUID(),
    body('medication_name').trim().notEmpty().isLength({ max: 200 }),
    body('dosage').trim().notEmpty().isLength({ max: 100 }),
    body('frequency').trim().notEmpty().isLength({ max: 100 }),
    body('quantity').isInt({ min: 1 }),
    body('refills_allowed').optional().isInt({ min: 0 }).toInt(),
    body('start_date').isISO8601(),
    body('end_date').optional().isISO8601(),
    body('instructions').optional().trim().isLength({ max: 500 }),
    body('diagnosis_id').optional().isUUID()
  ],
  validateRequest,
  asyncHandler(prescriptionController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('doctor', 'hospital_administrator'),
  [
    param('id').isUUID(),
    body('status').isIn(['completed', 'cancelled', 'discontinued'])
  ],
  validateRequest,
  asyncHandler(prescriptionController.update)
);

module.exports = router;
