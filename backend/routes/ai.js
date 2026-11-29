const axios = require('axios');
const express = require('express');

const router = express.Router();
const requestCounts = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 12;

function canUseAssistant(req) {
  return req.user && ['sponsor', 'performer'].includes(String(req.user.role || '').toLowerCase());
}

function checkRateLimit(userId) {
  const now = Date.now();
  const record = requestCounts.get(userId);
  if (!record || now - record.startedAt >= WINDOW_MS) {
    requestCounts.set(userId, { startedAt: now, count: 1 });
    return true;
  }
  if (record.count >= MAX_REQUESTS_PER_WINDOW) return false;
  record.count += 1;
  return true;
}

router.post('/chat', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Please log in to use the AI assistant.' });
  }
  if (!canUseAssistant(req)) {
    return res.status(403).json({ message: 'The AI assistant is available to sponsors and performers.' });
  }

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ message: 'AI is not configured yet. Add AI_API_KEY to the backend environment.' });
  }

  const messages = req.body && req.body.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 10) {
    return res.status(400).json({ message: 'Send between 1 and 10 messages.' });
  }

  const safeMessages = [];
  let totalCharacters = 0;
  for (const message of messages) {
    if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') {
      return res.status(400).json({ message: 'Each message must contain a user or assistant role and text.' });
    }
    const content = message.content.trim();
    if (!content || content.length > 4000) {
      return res.status(400).json({ message: 'Messages must contain between 1 and 4,000 characters.' });
    }
    totalCharacters += content.length;
    safeMessages.push({ role: message.role, content });
  }
  if (totalCharacters > 10000 || safeMessages[safeMessages.length - 1].role !== 'user') {
    return res.status(400).json({ message: 'Your request is too long or does not end with a question.' });
  }

  const userId = String(req.user._id || req.user.id || req.user.userId || '');
  if (!userId) {
    return res.status(401).json({ message: 'Please log in again to use the AI assistant.' });
  }
  if (!checkRateLimit(userId)) {
    return res.status(429).json({ message: 'You have reached the AI request limit. Please try again in a minute.' });
  }

  const baseUrl = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';

  try {
    const { data } = await axios.post(`${baseUrl}/chat/completions`, {
      model,
      messages: [
        {
          role: 'system',
          content: 'You are a helpful general-purpose assistant available in IbadahConnect. Answer a wide range of user questions clearly and respectfully. Do not claim access to the user account or orders unless information is explicitly provided in the conversation. For religious rulings, explain that you are not a qualified scholar and recommend consulting one. Do not request passwords, payment credentials, or unnecessary sensitive personal information.',
        },
        ...safeMessages,
      ],
      temperature: 0.6,
      max_tokens: 800,
    }, {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: 30000,
    });

    const reply = data && data.choices && data.choices[0] &&
      data.choices[0].message && data.choices[0].message.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      return res.status(502).json({ message: 'The AI provider returned an empty response. Please try again.' });
    }
    return res.json({ reply: reply.trim() });
  } catch (error) {
    const status = error.response && error.response.status;
    console.error('[AI] Provider request failed:', status || error.code || error.message);
    if (status === 401 || status === 403) {
      return res.status(502).json({ message: 'AI provider credentials are invalid. Please check the backend configuration.' });
    }
    if (status === 429) {
      return res.status(503).json({ message: 'The AI provider is busy. Please try again shortly.' });
    }
    return res.status(502).json({ message: 'The AI service could not answer right now. Please try again shortly.' });
  }
});

module.exports = router;
