const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const { authMiddleware } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validate');
const aiController = require('../controllers/ai');
const { asyncHandler } = require('../middleware/async-handler');

router.post(
  '/ask',
  authMiddleware,
  [
    body('question').trim().notEmpty().isLength({ max: 1000 }),
    body('context').optional().isString().trim().isLength({ max: 2000 }),
    body('conversation_id').optional().trim().isLength({ min: 1, max: 128 })
  ],
  validateRequest,
  asyncHandler(aiController.ask)
);

router.get(
  '/conversations',
  authMiddleware,
  [query('page').optional().isInt({ min: 1 }).toInt(),
   query('limit').optional().isInt({ min: 1, max: 100 }).toInt()],
  validateRequest,
  asyncHandler(aiController.listConversations)
);

router.get(
  '/health',
  authMiddleware,
  asyncHandler(aiController.health)
);

module.exports = router;
