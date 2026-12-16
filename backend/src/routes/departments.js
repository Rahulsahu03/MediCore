const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const departmentController = require('../controllers/departments');
const { asyncHandler } = require('../middleware/async-handler');

router.get(
  '/',
  authMiddleware,
  [query('page').optional().isInt({ min: 1 }).toInt(),
   query('limit').optional().isInt({ min: 1, max: 100 }).toInt()],
  validateRequest,
  asyncHandler(departmentController.list)
);

router.get(
  '/:id',
  authMiddleware,
  [param('id').isUUID()],
  validateRequest,
  asyncHandler(departmentController.getById)
);

router.post(
  '/',
  authMiddleware,
  authorizeRoles('hospital_administrator'),
  [
    body('name').trim().notEmpty().isLength({ max: 100 }),
    body('description').optional().trim().isLength({ max: 500 }),
    body('head_provider_id').optional().isUUID()
  ],
  validateRequest,
  asyncHandler(departmentController.create)
);

module.exports = router;
