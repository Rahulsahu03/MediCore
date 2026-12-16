const logger = require('../lib/logger');
const { v4: uuidv4 } = require('uuid');

const PROVIDER = process.env.AI_PROVIDER || 'mock'; // mock | openai-compatible
const MODEL = process.env.AI_MODEL || 'medicore-mock';
const BASE_URL = process.env.AI_BASE_URL || 'http://localhost:8000';
const API_KEY = process.env.AI_API_KEY || '';
const ENABLED = process.env.AI_ENABLED !== 'false';

const conversations = new Map(); // in-memory conversation store for demo

function isEnabled() {
  return ENABLED;
}

async function ask({ question, context, conversation_id, user_id, user_role, request_id }) {
  if (!isEnabled()) {
    return {
      provider: 'mock',
      model: 'medicore-mock',
      answer: 'AI assistance is currently disabled. Core hospital workflows remain fully available.',
      sources: [],
      grounded: false,
      disabled: true,
      request_id
    };
  }

  const convId = conversation_id || uuidv4();
  if (!conversations.has(convId)) {
    conversations.set(convId, []);
  }
  const history = conversations.get(convId);
  history.push({ role: 'user', content: question, timestamp: new Date().toISOString() });

  try {
    let answer;
    let sources = [];
    let grounded = false;

    if (PROVIDER === 'mock') {
      answer = `AI assistant (mock provider): I received your question about "${question}". This is a deterministic mock response. In production, configure AI_PROVIDER=openai-compatible and set AI_BASE_URL to a real OpenAI-compatible endpoint. Core clinical data: ${context || 'no additional context provided'}.`;
      sources = [{ type: 'note', text: 'Mock provider response - not grounded in live clinical data' }];
    } else {
      // OpenAI-compatible provider (native Node 18+ fetch)
      const resp = await fetch(`${BASE_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: 'system', content: 'You are a healthcare operations assistant for MediCore. Answer only from provided context. Do not provide medical diagnoses.' },
            ...history.slice(-5).map(h => ({ role: h.role, content: h.content })),
            { role: 'user', content: context ? `Context: ${context}\n\nQuestion: ${question}` : question }
          ],
          temperature: 0.2,
          max_tokens: 500
        }),
        signal: AbortSignal.timeout(parseInt(process.env.AI_TIMEOUT_MS || '10000'))
      });
      if (!resp.ok) throw new Error(`Provider returned ${resp.status}`);
      const data = await resp.json();
      answer = data.choices && data.choices[0] ? data.choices[0].message.content : 'No response';
      sources = [{ type: 'provider', text: `Model: ${MODEL} via ${BASE_URL}` }];
      grounded = true;
    }

    history.push({ role: 'assistant', content: answer, timestamp: new Date().toISOString() });

    return {
      provider: PROVIDER,
      model: MODEL,
      answer,
      sources,
      grounded,
      conversation_id: convId,
      disabled: false,
      request_id
    };
  } catch (err) {
    logger.error({ err, request_id, user_id }, 'AI request failed');
    return {
      provider: PROVIDER,
      model: MODEL,
      answer: 'AI assistance is temporarily unavailable. Please try again later. Core hospital workflows remain fully available.',
      sources: [],
      grounded: false,
      disabled: false,
      error: 'provider_unavailable',
      conversation_id: convId,
      request_id
    };
  }
}

async function listConversations({ user_id, page, limit }) {
  // Return this user's conversations (mock store)
  const all = Array.from(conversations.entries()).map(([id, msgs]) => ({
    conversation_id: id,
    last_message: msgs.length > 0 ? msgs[msgs.length - 1].content : '',
    updated_at: msgs.length > 0 ? msgs[msgs.length - 1].timestamp : null
  }));
  return { rows: all.slice((page - 1) * limit, page * limit), total: all.length };
}

async function health() {
  return {
    enabled: isEnabled(),
    provider: PROVIDER,
    model: MODEL,
    status: isEnabled() ? 'ok' : 'disabled',
    timestamp: new Date().toISOString()
  };
}

module.exports = { ask, listConversations, health, isEnabled };
