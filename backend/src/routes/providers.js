const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const providerController = require('../controllers/providers');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  [query('page').optional().isInt({ min: 1 }).toInt(),
   query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
   query('department_id').optional().isUUID()],
  validateRequest,
  asyncHandler(providerController.list)
);

router.get(
  '/:id',
  authMiddleware,
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(providerController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [
    body('first_name').trim().notEmpty().isLength({ max: 100 }),
    body('last_name').trim().notEmpty().isLength({ max: 100 }),
    body('email').isEmail().normalizeEmail(),
    body('specialty').trim().notEmpty().isLength({ max: 100 }),
    body('department_id').isUUID(),
    body('license_number').trim().notEmpty().isLength({ max: 50 }),
    body('phone').optional().trim().isMobilePhone()
  ],
  validateRequest,
  asyncHandler(providerController.create)
);

module.exports = router;
