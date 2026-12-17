jest.mock('../src/lib/db', () => {
  const pool = { query: jest.fn() };
  const transaction = jest.fn(async (callback) => callback({ query: pool.query }));
  return { pool, transaction };
});

const { pool, transaction } = require('../src/lib/db');
const aiService = require('../src/services/ai-service');

const activeConversation = {
  id: 'database-id',
  conversation_id: 'conversation-1',
  user_id: 'user-1',
  tenant_id: 'tenant-1',
  scope_id: null,
  expires_at: new Date(Date.now() + 60_000),
};

describe('AI service persistence and privacy boundaries', () => {
  beforeEach(() => {
    pool.query.mockReset();
    transaction.mockClear();
    transaction.mockImplementation(async (callback) => callback({ query: pool.query }));
  });

  it('persists each successful turn and lists it from the database', async () => {
    pool.query.mockImplementation(async (sql) => {
      if (sql.includes('INSERT INTO ai_conversations')) return { rows: [activeConversation] };
      if (sql.includes('SELECT role, content FROM ai_messages')) return { rows: [] };
      if (sql.includes('SELECT id FROM ai_conversations')) return { rows: [{ id: activeConversation.id }] };
      if (sql.includes('SELECT COALESCE(MAX(message_index)')) return { rows: [{ last_index: '0' }] };
      if (sql.includes('SELECT COUNT(*)')) return { rows: [{ count: '1' }] };
      if (sql.includes('SELECT conversation.conversation_id')) {
        return {
          rows: [{
            conversation_id: activeConversation.conversation_id,
            last_message: 'MediCore assistant response',
            updated_at: new Date().toISOString(),
            feedback: null,
          }],
        };
      }
      return { rows: [], rowCount: 1 };
    });

    const result = await aiService.ask({
      question: 'Where can I see my appointment?',
      user_id: 'user-1',
      tenant_id: 'tenant-1',
      request_id: 'request-1',
    });

    expect(result.conversation_id).toBe(activeConversation.conversation_id);
    expect(result.answer).toContain('MediCore assistant');
    const insert = pool.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO ai_messages'));
    expect(insert[0]).toContain('message_index');
    expect(insert[1][2]).toBe('Where can I see my appointment?');
    expect(insert[1][4]).toBe(result.answer);

    const listed = await aiService.listConversations({
      user_id: 'user-1',
      tenant_id: 'tenant-1',
      page: 1,
      limit: 20,
    });
    expect(listed).toMatchObject({
      total: 1,
      rows: [{ conversation_id: activeConversation.conversation_id }],
    });
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it('does not expose a conversation to another user or tenant', async () => {
    pool.query.mockResolvedValue({ rows: [] });

    await expect(aiService.ask({
      question: 'Show that conversation',
      conversation_id: activeConversation.conversation_id,
      user_id: 'user-2',
      tenant_id: 'tenant-1',
    })).rejects.toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });

    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE conversation_id = $1 AND user_id = $2 AND tenant_id = $3'),
      [activeConversation.conversation_id, 'user-2', 'tenant-1'],
    );
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  it('prevents a persisted conversation from carrying context to another patient', async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ ...activeConversation, scope_id: 'patient-1' }],
    });

    await expect(aiService.ask({
      question: 'Summarize another record.',
      conversation_id: activeConversation.conversation_id,
      user_id: 'user-1',
      tenant_id: 'tenant-1',
      scope_id: 'patient-2',
    })).rejects.toMatchObject({ statusCode: 409, code: 'CONVERSATION_SCOPE_MISMATCH' });

    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  it('deletes an expired conversation and rejects attempts to resume it', async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [{ ...activeConversation, expires_at: new Date(Date.now() - 1_000) }],
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });

    await expect(aiService.ask({
      question: 'Resume this conversation',
      conversation_id: activeConversation.conversation_id,
      user_id: 'user-1',
      tenant_id: 'tenant-1',
    })).rejects.toMatchObject({ statusCode: 410, code: 'CONVERSATION_EXPIRED' });

    expect(pool.query.mock.calls[1]).toEqual([
      'DELETE FROM ai_conversations WHERE id = $1',
      [activeConversation.id],
    ]);
  });

  it('stores bounded feedback without returning correction text', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [activeConversation] })
      .mockResolvedValueOnce({ rows: [{ id: activeConversation.id }], rowCount: 1 });
    const correction = 'x'.repeat(1200);

    await expect(aiService.recordFeedback({
      conversation_id: activeConversation.conversation_id,
      user_id: 'user-1',
      tenant_id: 'tenant-1',
      helpful: false,
      correction,
    })).resolves.toEqual({
      conversation_id: activeConversation.conversation_id,
      helpful: false,
      correction_recorded: true,
    });

    expect(pool.query.mock.calls[1][1]).toEqual([
      false,
      'x'.repeat(1000),
      activeConversation.id,
      'user-1',
      'tenant-1',
    ]);
  });

  it('purges expired conversations and relies on the database cascade for messages', async () => {
    pool.query.mockResolvedValue({ rowCount: 2 });

    await expect(aiService.cleanupExpiredConversations()).resolves.toBe(2);
    expect(pool.query).toHaveBeenCalledWith(
      'DELETE FROM ai_conversations WHERE expires_at <= NOW()',
    );
  });
});
