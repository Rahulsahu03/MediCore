const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const labOrderController = require('../controllers/lab-orders');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'laboratory_technician', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('patient_id').optional().isUUID(),
    query('encounter_id').optional().isUUID(),
    query('status').optional().isIn(['ordered', 'collected', 'in_progress', 'completed', 'cancelled'])
  ],
  validateRequest,
  asyncHandler(labOrderController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'laboratory_technician', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(labOrderController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('doctor', 'nurse', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('encounter_id').isUUID(),
    body('test_name').trim().notEmpty().isLength({ max: 200 }),
    body('test_code').trim().notEmpty().isLength({ max: 50 }),
    body('priority').optional().isIn(['routine', 'urgent', 'stat']).default('routine'),
    body('clinical_notes').optional().trim().isLength({ max: 500 }),
    body('ordered_by_provider_id').isUUID()
  ],
  validateRequest,
  asyncHandler(labOrderController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('doctor', 'nurse', 'laboratory_technician', 'hospital_administrator'),
  [
    param('id').isUUID(),
    body('status').isIn(['collected', 'in_progress', 'cancelled'])
  ],
  validateRequest,
  asyncHandler(labOrderController.update)
);

module.exports = router;
