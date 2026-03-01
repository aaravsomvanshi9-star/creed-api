const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '2mb' }));

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ status: 'Creed API running', timestamp: new Date().toISOString() });
});

// ─── Anthropic proxy ──────────────────────────────────────────────────────────
// POST /api/claude  { messages: [...], system: "..." }
app.post('/api/claude', async (req, res) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured on server' });

  const { messages, system, max_tokens = 1500 } = req.body;
  if (!messages) return res.status(400).json({ error: 'messages required' });

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-5',
        max_tokens,
        system: system || 'You are a helpful AI study assistant.',
        messages,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: err.error?.message || 'Anthropic API error' });
    }

    const data = await response.json();
    res.json({ text: data.content?.[0]?.text || '' });
  } catch (e) {
    console.error('Anthropic error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── Sora / OpenAI proxy ──────────────────────────────────────────────────────
// POST /api/sora/create  { prompt, size, seconds }
app.post('/api/sora/create', async (req, res) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OPENAI_API_KEY not configured on server' });

  const { prompt, size = '480p', seconds = 5 } = req.body;
  if (!prompt) return res.status(400).json({ error: 'prompt required' });

  try {
    const response = await fetch('https://api.openai.com/v1/videos', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'sora-2', prompt, size, seconds, n: 1 }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: err.error?.message || 'Sora API error' });
    }

    const data = await response.json();
    res.json(data);
  } catch (e) {
    console.error('Sora create error:', e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/sora/poll/:jobId
app.get('/api/sora/poll/:jobId', async (req, res) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OPENAI_API_KEY not configured on server' });

  try {
    const response = await fetch(`https://api.openai.com/v1/videos/${req.params.jobId}`, {
      headers: { 'Authorization': `Bearer ${key}` },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return res.status(response.status).json({ error: err.error?.message || 'Poll error' });
    }

    const data = await response.json();
    res.json(data);
  } catch (e) {
    console.error('Sora poll error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`Creed API running on port ${PORT}`));
