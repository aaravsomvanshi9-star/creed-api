const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Explicit CORS for all origins (needed for file:// and any domain) ────────
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.json({ limit: '2mb' }));

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ status: 'Creed API running', timestamp: new Date().toISOString() });
});

// ─── Anthropic proxy ──────────────────────────────────────────────────────────
app.post('/api/claude', async (req, res) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set on server' });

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

    const data = await response.json();

    if (!response.ok) {
      console.error('Anthropic error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message || 'Anthropic API error' });
    }

    res.json({ text: data.content?.[0]?.text || '' });
  } catch (e) {
    console.error('Claude route error:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── Sora / OpenAI proxy ──────────────────────────────────────────────────────
app.post('/api/sora/create', async (req, res) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OPENAI_API_KEY not set on server' });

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

    const data = await response.json();
    if (!response.ok) {
      console.error('Sora error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message || 'Sora API error' });
    }

    res.json(data);
  } catch (e) {
    console.error('Sora create error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/sora/poll/:jobId', async (req, res) => {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return res.status(500).json({ error: 'OPENAI_API_KEY not set on server' });

  try {
    const response = await fetch(`https://api.openai.com/v1/videos/${req.params.jobId}`, {
      headers: { 'Authorization': `Bearer ${key}` },
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Poll error' });
    }

    res.json(data);
  } catch (e) {
    console.error('Sora poll error:', e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`Creed API running on port ${PORT}`));
