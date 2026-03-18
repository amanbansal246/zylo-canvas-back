import type { NextApiRequest, NextApiResponse } from 'next';
import crypto from 'crypto';
import payload from 'payload';
import { mapBuzzBoardToPayload } from '../../../src/lib/bbToPayloadMapper';

// ─── BuzzBoard fires this when Zylo agent finishes generating content ─────────
// This replaces the previous polling loop entirely.
//
// BuzzBoard request body:
// {
//   orderId: "BB-12345",          // BuzzBoard's internal order ID
//   display_id: "PWS-987872",     // Human-readable ID shown in UI
//   tier: "Standard",
//   business: { name, industry, summary },
//   pages: [{ id, title, fields: [{ type, label, value }] }],
//   page_inputs: [...],
//   signature: "hmac-sha256-..."  // Webhook signature for verification
// }

const WEBHOOK_SECRET = process.env.BUZZBOARD_WEBHOOK_SECRET ?? '';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // ── 1. Verify webhook signature ───────────────────────────────────────────
  const signature = req.headers['x-buzzboard-signature'];
  if (WEBHOOK_SECRET && !verifySignature(req.body, signature as string)) {
    console.error('[webhook] Invalid signature');
    return res.status(401).json({ error: 'Invalid signature' });
  }

  const body = req.body;

  if (!body?.orderId && !body?.id) {
    return res.status(400).json({ error: 'Missing orderId in payload' });
  }

  try {
    // ── 2. Check if canvas order already exists (idempotency) ─────────────
    const existing = await payload.find({
      collection: 'canvas-orders',
      where: {
        buzzboardOrderId: {
          equals: String(body.id ?? body.orderId),
        },
      },
      limit: 1,
    });

    if (existing.docs.length > 0) {
      // Already created — BuzzBoard may retry webhooks, this is fine
      console.log(`[webhook] Order ${body.orderId} already exists, skipping`);
      return res.status(200).json({
        ok: true,
        payloadOrderId: existing.docs[0].id,
        message: 'Order already exists',
      });
    }

    // ── 3. Map BuzzBoard format → Payload schema ──────────────────────────
    // Extract top-level meta fields explicitly — the real BB payload is a JSON
    // array of pages at the root, so business/order metadata comes from the
    // wrapper object that BuzzBoard sends alongside the pages array.
    const mappedOrder = mapBuzzBoardToPayload(
      body.pages ?? body,  // the page array — either nested or the body itself
      {
        buzzboardOrderId: String(body.id       ?? body.orderId    ?? ''),
        orderId:          String(body.display_id ?? body.order_number ?? body.id ?? ''),
        tier:             body.tier ?? 'Standard',
        businessName:     body.business?.name ?? body.businessName ?? '',
        industry:         body.business?.industry ?? body.industry ?? '',
        briefSummary:     body.business?.summary  ?? body.briefSummary ?? '',
      }
    );

    // ── 4. Create the canvas order in Payload ─────────────────────────────
    const created = await payload.create({
      collection: 'canvas-orders',
      data: mappedOrder,
    });

    console.log(`[webhook] Created canvas order ${created.id} for BB order ${body.orderId}`);

    // ── 5. Return the delegation URL back to BuzzBoard ────────────────────
    // BuzzBoard uses this to redirect the editor to the canvas
    const canvasUrl = `${process.env.NEXT_PUBLIC_SERVER_URL}/canvas/${created.id}`;

    return res.status(201).json({
      ok: true,
      payloadOrderId: created.id,
      canvasUrl,
    });

  } catch (err) {
    console.error('[webhook] Failed to create canvas order:', err);
    return res.status(500).json({ error: 'Failed to create canvas order' });
  }
}

// ─── HMAC-SHA256 signature verification ───────────────────────────────────────

function verifySignature(body: any, signature: string): boolean {
  if (!WEBHOOK_SECRET || !signature) return false;
  const expected = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(JSON.stringify(body))
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(expected),
    Buffer.from(signature.replace('sha256=', ''))
  );
}
