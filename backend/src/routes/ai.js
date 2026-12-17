const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const { authMiddleware, authorizeRoles } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const aiController = require('../controllers/ai');
const { asyncHandler } = require('../middleware/async-handler');
const { userRateLimit } = require('../middleware/user-rate-limit');

const assistantRoles = ['patient', 'doctor', 'nurse', 'hospital_administrator'];

router.post(
  '/ask',
  authMiddleware,
  authorizeRoles(...assistantRoles),
  userRateLimit({ limit: 20, windowMs: 60_000 }),
  [
    body('question').trim().notEmpty().isLength({ max: 1000 }),
    body('patient_id').optional().isUUID(),
    body('conversation_id').optional().trim().isLength({ min: 1, max: 128 })
  ],
  validateRequest,
  asyncHandler(aiController.ask)
);

router.get(
  '/conversations',
  authMiddleware,
  authorizeRoles(...assistantRoles),
  [query('page').optional().isInt({ min: 1 }).toInt(),
   query('limit').optional().isInt({ min: 1, max: 100 }).toInt()],
  validateRequest,
  asyncHandler(aiController.listConversations)
);

router.post(
  '/feedback',
  authMiddleware,
  authorizeRoles(...assistantRoles),
  userRateLimit({ limit: 20, windowMs: 60_000 }),
  [
    body('conversation_id').trim().notEmpty().isLength({ max: 128 }),
    body('helpful').isBoolean().toBoolean(),
    body('correction').optional().trim().isLength({ max: 1000 }),
  ],
  validateRequest,
  asyncHandler(aiController.feedback)
);

router.get(
  '/health',
  authMiddleware,
  authorizeRoles(...assistantRoles),
  asyncHandler(aiController.health)
);

module.exports = router;
