import type { NextApiRequest, NextApiResponse } from 'next';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? '';
const MODEL = 'claude-sonnet-4-20250514';
const MAX_TOKENS = 2000; // Higher limit to handle multi-field page edits

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });

  const { systemPrompt, messages } = req.body;

  if (!systemPrompt || !Array.isArray(messages) || !messages.length) {
    return res.status(400).json({ error: 'Missing systemPrompt or messages' });
  }

  try {
    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages,
      }),
    });

    if (!claudeRes.ok) {
      const err = await claudeRes.text();
      console.error('[ai-assist] Claude error:', err);
      return res.status(502).json({ error: 'AI service error — please try again' });
    }

    const data = await claudeRes.json();
    const text = data.content?.[0]?.text ?? '';

    // Return the raw text — parsing happens client-side in editApplicator
    return res.status(200).json({ text });

  } catch (err) {
    console.error('[ai-assist] Unexpected error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
