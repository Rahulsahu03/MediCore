const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const patientController = require('../controllers/patients');
const { asyncHandler } = require('../middleware/async-handler');

// GET /api/v1/patients - list patients
router.get(
  '/',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'billing_officer', 'hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('search').optional().isString().trim().isLength({ max: 100 })
  ],
  validateRequest,
  asyncHandler(patientController.list)
);

// GET /api/v1/patients/:id - get patient (record-level auth in controller)
router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'doctor', 'nurse', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(patientController.getById)
);

// POST /api/v1/patients - register patient
router.post(
  '/',
  authMiddleware,
  authorizeRoles('receptionist', 'hospital_administrator'),
  [
    body('first_name').trim().notEmpty().isLength({ max: 100 }),
    body('last_name').trim().notEmpty().isLength({ max: 100 }),
    body('email').isEmail().normalizeEmail(),
    body('phone').optional().trim().isMobilePhone(),
    body('date_of_birth').isISO8601(),
    body('gender').optional().isIn(['male', 'female', 'other', 'prefer_not_to_say']),
    body('address').optional().trim().isLength({ max: 255 }),
    body('emergency_contact_name').optional().trim().isLength({ max: 100 }),
    body('emergency_contact_phone').optional().trim().isMobilePhone()
  ],
  validateRequest,
  asyncHandler(patientController.create)
);

// PUT /api/v1/patients/:id - update patient
router.put(
  '/:id',
  authMiddleware,
  authorizeRoles('patient', 'receptionist', 'hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(patientController.update)
);

module.exports = router;
