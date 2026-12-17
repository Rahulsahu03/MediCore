const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const billingController = require('../controllers/billing');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('billing_officer', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('patient_id').optional().isUUID(),
    query('status').optional().isIn(['draft', 'issued', 'paid', 'overdue', 'voided'])
  ],
  validateRequest,
  asyncHandler(billingController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('billing_officer', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(billingController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('billing_officer', 'hospital_administrator'),
  [
    body('patient_id').isUUID(),
    body('encounter_id').optional().isUUID(),
    body('line_items').isArray({ min: 1 }),
    body('line_items.*.description').trim().notEmpty().isLength({ max: 200 }),
    body('line_items.*.amount').isFloat({ min: 0 }),
    body('line_items.*.quantity').isInt({ min: 1 }),
    body('due_date').optional().isISO8601(),
    body('idempotency_key').optional().trim().isLength({ min: 1, max: 128 })
  ],
  validateRequest,
  asyncHandler(billingController.create)
);

router.post(
  '/:id/issue',
  authMiddleware,
  authorizeRoles('billing_officer', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(billingController.issue)
);

router.post(
  '/:id/pay',
  authMiddleware,
  authorizeRoles('billing_officer', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(billingController.recordPayment)
);

module.exports = router;
