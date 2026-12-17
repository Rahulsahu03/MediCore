const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const consentController = require('../controllers/consents');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('patient_id').optional().isUUID(),
    query('consent_type').optional().isString()
  ],
  validateRequest,
  asyncHandler(consentController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(consentController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('patient'),
  [
    body('patient_id').isUUID(),
    body('consent_type').trim().notEmpty().isLength({ max: 50 }),
    body('granted').isBoolean().toBoolean(),
    body('scope').optional().trim().isLength({ max: 200 }),
    body('expires_at').optional().isISO8601()
  ],
  validateRequest,
  asyncHandler(consentController.create)
);

router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('patient'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(consentController.update)
);

module.exports = router;
