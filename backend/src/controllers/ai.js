const { asyncHandler } = require('../middleware/async-handler');
const aiService = require('../services/ai-service');

const aiController = {
  ask: asyncHandler(async (req, res) => {
    const { question, context, conversation_id } = req.body;
    const user = req.user;

    const result = await aiService.ask({
      question,
      context,
      conversation_id,
      user_id: user.id,
      user_role: user.role,
      request_id: req.request_id
    });

    res.json({ data: result, request_id: req.request_id });
  }),

  listConversations: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const result = await aiService.listConversations({ user_id: req.user.id, page, limit });
    res.json({ data: result.rows, meta: { total: result.total, page, limit }, request_id: req.request_id });
  }),

  health: asyncHandler(async (req, res) => {
    const health = await aiService.health();
    res.json({ ...health, request_id: req.request_id });
  })
};

module.exports = aiController;
module.exports.aiController = aiController;
