const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const authController = require('../controllers/auth');
const { asyncHandler } = require('../middleware/async-handler');

router.post(
  '/register',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 8 }),
    body('role').isIn(['patient', 'receptionist', 'doctor', 'nurse', 'laboratory_technician', 'billing_officer', 'hospital_administrator']),
    body('first_name').trim().notEmpty(),
    body('last_name').trim().notEmpty()
  ],
  validateRequest,
  asyncHandler(authController.register)
);

router.post(
  '/login',
  [body('email').isEmail(), body('password').notEmpty()],
  validateRequest,
  asyncHandler(authController.login)
);

router.post(
  '/refresh',
  [body('refresh_token').notEmpty()],
  validateRequest,
  asyncHandler(authController.refresh)
);

router.post(
  '/revoke',
  [body('refresh_token').notEmpty()],
  validateRequest,
  asyncHandler(authController.revoke)
);

router.get('/me', asyncHandler(authController.me));

module.exports = router;
