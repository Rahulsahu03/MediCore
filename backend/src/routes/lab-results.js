const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const labResultController = require('../controllers/lab-results');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'laboratory_technician', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('lab_order_id').optional().isUUID(),
    query('patient_id').optional().isUUID()
  ],
  validateRequest,
  asyncHandler(labResultController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'laboratory_technician', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(labResultController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('laboratory_technician', 'hospital_administrator'),
  [
    body('lab_order_id').isUUID(),
    body('result_value').trim().notEmpty().isLength({ max: 500 }),
    body('unit').optional().trim().isLength({ max: 50 }),
    body('reference_range').optional().trim().isLength({ max: 100 }),
    body('is_abnormal').optional().isBoolean().toBoolean(),
    body('resulted_at').isISO8601(),
    body('verified_by_provider_id').optional().isUUID()
  ],
  validateRequest,
  asyncHandler(labResultController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('laboratory_technician', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(labResultController.update)
);

module.exports = router;
