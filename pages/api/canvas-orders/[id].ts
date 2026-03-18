import type { NextApiRequest, NextApiResponse } from 'next';
import payload from 'payload';
import { payloadToCanvasOrder } from '../../../src/lib/payloadMapper';

// ─── GET /api/canvas-orders/:id ───────────────────────────────────────────────
// Angular calls this to:
//   1. Load the canvas order on mount
//   2. Poll for reviewReport.completedAt after locking
//
// PATCH /api/canvas-orders/:id
// Angular calls this to:
//   1. Save field changes (auto-save)
//   2. Update canvas status (lock / submit)
//
// This consolidates what was previously scattered across several
// Payload-internal calls into a clean REST interface for Angular.

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query as { id: string };

  // ── CORS — allow the Angular app origin ───────────────────────────────────
  const origin = req.headers.origin ?? '';
  const allowedOrigins = (process.env.ANGULAR_APP_URL ?? '').split(',').map(s => s.trim()).filter(Boolean);

  if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') return res.status(204).end();

  // ── Auth — Payload JWT ────────────────────────────────────────────────────
  // Payload attaches req.user via its JWT middleware when the token is passed
  // as a cookie or Authorization: JWT <token> header.
  // Angular sends it as a cookie (set at login) automatically.

  try {
    if (!payload.initialized) {
      await payload.init({
        secret:   process.env.PAYLOAD_SECRET ?? '',
        mongoURL: process.env.MONGODB_URI    ?? '',
        express:  undefined,
        local:    true,
      });
    }
  } catch {
    // Already initialized — safe to ignore
  }

  // ── GET ───────────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    try {
      const doc = await payload.findByID({
        collection:     'canvas-orders',
        id,
        overrideAccess: false,
        user:           (req as any).user,
      });

      if (!doc) return res.status(404).json({ error: 'Order not found' });

      // Map Payload document → clean CanvasOrder type Angular understands
      return res.status(200).json(payloadToCanvasOrder(doc));

    } catch (err: any) {
      if (err?.status === 403) return res.status(403).json({ error: 'Forbidden' });
      console.error('[canvas-orders GET]', err);
      return res.status(500).json({ error: 'Failed to load order' });
    }
  }

  // ── PATCH ─────────────────────────────────────────────────────────────────
  if (req.method === 'PATCH') {
    try {
      const updates = req.body;

      // Validate: only allow safe fields to be patched from the frontend.
      // Angular may send: { pages, status }
      // It must NOT be able to overwrite buzzboardOrderId, orderId, etc.
      const allowed = ['pages', 'status', 'wordCount'];
      const sanitised: Record<string, any> = {};
      for (const key of allowed) {
        if (key in updates) sanitised[key] = updates[key];
      }

      if (Object.keys(sanitised).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      // If status is being changed, validate the transition
      if ('status' in sanitised) {
        const current = await payload.findByID({
          collection:     'canvas-orders',
          id,
          overrideAccess: false,
          user:           (req as any).user,
        });
        if (!current) return res.status(404).json({ error: 'Order not found' });

        const validTransitions: Record<string, string[]> = {
          draft:     ['locked'],
          locked:    ['draft', 'submitted'],
          submitted: [],
        };
        const currentStatus = current.status as string;
        const nextStatus    = sanitised.status as string;
        if (!validTransitions[currentStatus]?.includes(nextStatus)) {
          return res.status(400).json({
            error: `Invalid status transition: ${currentStatus} → ${nextStatus}`,
          });
        }
      }

      const updated = await payload.update({
        collection:     'canvas-orders',
        id,
        overrideAccess: false,
        user:           (req as any).user,
        data:           sanitised,
      });

      return res.status(200).json(payloadToCanvasOrder(updated));

    } catch (err: any) {
      if (err?.status === 403) return res.status(403).json({ error: 'Forbidden' });
      console.error('[canvas-orders PATCH]', err);
      return res.status(500).json({ error: 'Failed to update order' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
