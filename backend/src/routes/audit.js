const express = require('express');
const router = express.Router();
const { query, param } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const auditController = require('../controllers/audit');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    query('user_id').optional().isUUID(),
    query('action').optional().isString().trim().isLength({ max: 100 }),
    query('resource_type').optional().isString().trim().isLength({ max: 100 }),
    query('date_from').optional().isISO8601(),
    query('date_to').optional().isISO8601()
  ],
  validateRequest,
  asyncHandler(auditController.list)
);

router.get(
  '/:id',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(auditController.getById)
);

module.exports = router;
