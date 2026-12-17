const express = require('express');
const { query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const dashboardController = require('../controllers/dashboard');
const { asyncHandler } = require('../middleware/async-handler');

const router = express.Router();
const dashboardRoles = [
  'patient',
  'receptionist',
  'doctor',
  'nurse',
  'laboratory_technician',
  'billing_officer',
  'hospital_administrator',
];

router.get(
  '/overview',
  authMiddleware,
  authorizeRoles(...dashboardRoles),
  [
    query('date').optional().isISO8601({ strict: true, strictSeparator: true }),
    query('timezone').optional().trim().notEmpty().isLength({ max: 64 }).custom((timezone) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        return true;
      } catch {
        throw new Error('A valid IANA timezone is required.');
      }
    }),
  ],
  validateRequest,
  asyncHandler(dashboardController.overview)
);

module.exports = router;
