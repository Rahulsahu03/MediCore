const express = require('express');
const { body, param } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/async-handler');
const { fhirController } = require('../controllers/fhir');

const router = express.Router();
const supportedTypes = ['Patient', 'Appointment', 'Encounter', 'Observation'];
const readers = [
  'patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'
];

router.post(
  '/sandbox/notifications',
  authMiddleware,
  authorizeRoles(...readers),
  [
    body('patient_id').isUUID(),
    body('channel').isIn(['email', 'sms']),
    body('message').isString().trim().notEmpty().isLength({ max: 500 })
  ],
  validateRequest,
  asyncHandler(fhirController.createSandboxNotification)
);

router.get(
  '/:resourceType/:id',
  authMiddleware,
  authorizeRoles(...readers),
  [
    param('resourceType').isIn(supportedTypes),
    param('id').isUUID()
  ],
  validateRequest,
  asyncHandler(fhirController.getResource)
);

router.post(
  '/:resourceType',
  authMiddleware,
  authorizeRoles('receptionist', 'hospital_administrator'),
  express.json({ type: 'application/fhir+json', limit: '1mb' }),
  [
    param('resourceType').isIn(supportedTypes),
    body().isObject()
  ],
  validateRequest,
  asyncHandler(fhirController.importResource)
);

module.exports = router;
