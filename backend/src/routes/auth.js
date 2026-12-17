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
    body('role').equals('patient'),
    body('first_name').trim().notEmpty(),
    body('last_name').trim().notEmpty(),
    body('date_of_birth').isISO8601({ strict: true }).custom((value) => new Date(value) < new Date()),
    body('phone').optional().trim().isLength({ max: 50 }),
    body('gender').optional().trim().isLength({ max: 20 })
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

router.get('/me', require('../middleware/auth').authMiddleware, asyncHandler(authController.me));

module.exports = router;
