import type { CollectionAfterChangeHook } from 'payload/types';
import { serializeToPlainText } from '../lib/lexicalSerializers';

const BUZZBOARD_API = process.env.BUZZBOARD_API_URL ?? '';
const BUZZBOARD_API_KEY = process.env.BUZZBOARD_API_KEY ?? '';

// ─── Hook: fires when canvas status changes to 'locked' ───────────────────────
// Triggers the AI content review job.
export const onCanvasLocked: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  req,
}) => {
  if (doc.status !== 'locked' || previousDoc?.status === 'locked') return doc;

  // Stamp lockedAt
  await req.payload.update({
    collection: 'canvas-orders',
    id: doc.id,
    data: { lockedAt: new Date().toISOString() },
  });

  // Fire AI review as a background job (fire-and-forget).
  // The review endpoint calls Claude, parses structural issues,
  // and writes them back to doc.reviewReport.issues.
  // Canvas polls /api/canvas-orders/:id every 2s until reviewReport.completedAt is set.
  const serverUrl = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:3000';
  fetch(`${serverUrl}/api/canvas/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payloadOrderId: doc.id }),
  }).catch((err) => console.error('[onCanvasLocked] Review job failed to start:', err));

  return doc;
};

// ─── Hook: fires when canvas status changes to 'submitted' ───────────────────
// Serialises Lexical JSON → plain text and pushes final copy to BuzzBoard.
export const onCanvasSubmitted: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
}) => {
  if (doc.status !== 'submitted' || previousDoc?.status === 'submitted') return doc;

  if (!BUZZBOARD_API || !doc.buzzboardOrderId) return doc;

  try {
    // Convert each field's Lexical JSON value to plain text for BuzzBoard
    const plainPages = (doc.pages ?? []).map((page: any) => ({
      pageId:    page.pageId,
      pageTitle: page.pageTitle,
      fields: (page.fields ?? []).map((field: any) => ({
        fieldId: field.fieldId,
        type:    field.type,
        label:   field.label,
        // BuzzBoard receives clean plain text — no Lexical JSON
        value:   field.plainValue ?? serializeToPlainText(field.value),
      })),
    }));

    await fetch(`${BUZZBOARD_API}/orders/${doc.buzzboardOrderId}/canvas-submit`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${BUZZBOARD_API_KEY}`,
      },
      body: JSON.stringify({
        orderId:      doc.orderId,
        submittedAt:  new Date().toISOString(),
        pages:        plainPages,
      }),
    });

    console.log(`[onCanvasSubmitted] Pushed order ${doc.buzzboardOrderId} to BuzzBoard`);
  } catch (err) {
    console.error('[onCanvasSubmitted] Failed to push to BuzzBoard:', err);
    // Don't throw — submission already happened in Payload.
    // BuzzBoard failure should be handled by a retry queue in production.
  }

  return doc;
};

// ─── Hook: keep plainValue in sync with Lexical value on every save ──────────
// Runs on every field update. Ensures plainValue is always current
// for AI prompt context and word count calculations.
export const syncPlainValue: CollectionAfterChangeHook = async ({
  doc,
  req,
}) => {
  let changed = false;
  const updatedPages = (doc.pages ?? []).map((page: any) => ({
    ...page,
    fields: (page.fields ?? []).map((field: any) => {
      const plain = serializeToPlainText(field.value);
      if (plain !== field.plainValue) {
        changed = true;
        return { ...field, plainValue: plain };
      }
      return field;
    }),
  }));

  if (!changed) return doc;

  // Compute word count across all plain values
  const allText = updatedPages
    .flatMap((p: any) => p.fields.map((f: any) => f.plainValue ?? ''))
    .join(' ');
  const wordCount = allText.trim().split(/\s+/).filter(Boolean).length;

  await req.payload.update({
    collection: 'canvas-orders',
    id: doc.id,
    data: { pages: updatedPages, wordCount },
  });

  return { ...doc, pages: updatedPages, wordCount };
};
