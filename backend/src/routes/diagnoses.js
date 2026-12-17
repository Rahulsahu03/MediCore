const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const diagnosisController = require('../controllers/diagnoses');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('encounter_id').optional().isUUID(),
    query('patient_id').optional().isUUID()
  ],
  validateRequest,
  asyncHandler(diagnosisController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(diagnosisController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('doctor', 'hospital_administrator'),
  [
    body('encounter_id').isUUID(),
    body('patient_id').isUUID(),
    body('code').trim().notEmpty().isLength({ max: 20 }),
    body('code_system').trim().notEmpty().isLength({ max: 20 }),
    body('description').trim().notEmpty().isLength({ max: 500 }),
    body('is_primary').optional().isBoolean().toBoolean(),
    body('confidence').optional().isFloat({ min: 0, max: 1 }).toFloat()
  ],
  validateRequest,
  asyncHandler(diagnosisController.create)
);

module.exports = router;
