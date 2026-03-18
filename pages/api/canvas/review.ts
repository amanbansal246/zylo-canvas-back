import type { NextApiRequest, NextApiResponse } from 'next';
import payload from 'payload';
import { serializeToPlainText } from '../../../payload/lib/lexicalSerializers';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY ?? '';

// ─── Structural checks (blocking per PRD p.29) ────────────────────────────────

interface StructuralIssue {
  pageId:      string;
  pageName:    string;
  sectionName: string;
  issueText:   string;
  issueType:   'structural' | 'grammar' | 'mapping' | 'content';
  fixedContent?: string;
  reasoning:   string;
}

function runStructuralChecks(pages: any[]): StructuralIssue[] {
  const issues: StructuralIssue[] = [];
  const seenPageNumbers = new Set<number>();

  pages.forEach((page) => {
    // 1. Page integrity — page marker present and parseable
    if (!page.pageId || !page.pageTitle) {
      issues.push({
        pageId: page.pageId ?? 'unknown',
        pageName: page.pageTitle ?? 'Unknown',
        sectionName: 'Page marker',
        issueText: 'Page is missing a valid ID or title.',
        issueType: 'structural',
        reasoning: 'missing page marker',
      });
    }

    // 2. Duplicate page numbers
    if (seenPageNumbers.has(page.pageNumber)) {
      issues.push({
        pageId: page.pageId,
        pageName: page.pageTitle,
        sectionName: 'Page structure',
        issueText: `Duplicate page number ${page.pageNumber} detected.`,
        issueType: 'structural',
        reasoning: 'duplicate page marker',
      });
    }
    seenPageNumbers.add(page.pageNumber);

    // 3. Field mapping completeness — hero fields required per page
    const fieldTypes = (page.fields ?? []).map((f: any) => f.type);
    const hasHero = fieldTypes.includes('hero_title') || fieldTypes.includes('heading_h1');
    if (!hasHero) {
      issues.push({
        pageId: page.pageId,
        pageName: page.pageTitle,
        sectionName: 'Required fields',
        issueText: 'Page is missing a hero title or H1 heading.',
        issueType: 'mapping',
        reasoning: 'missing required field',
      });
    }

    // 4. Empty field values
    (page.fields ?? []).forEach((field: any) => {
      const value = field.plainValue ?? serializeToPlainText(field.value) ?? '';
      if (!value.trim()) {
        issues.push({
          pageId: page.pageId,
          pageName: page.pageTitle,
          sectionName: field.label,
          issueText: `Field "${field.label}" is empty.`,
          issueType: 'content',
          reasoning: 'empty field',
        });
      }
    });
  });

  return issues;
}

// ─── Claude content review ────────────────────────────────────────────────────

async function runContentReview(
  pages: any[],
  businessBrief: any
): Promise<StructuralIssue[]> {
  // Build a plain text representation of the full canvas for Claude
  const canvasText = pages.map((page) => {
    const fields = (page.fields ?? []).map((f: any) => {
      const val = f.plainValue ?? serializeToPlainText(f.value) ?? '';
      return `[${f.label}]\n${val}`;
    }).join('\n\n');
    return `=== ${page.pageTitle} ===\n${fields}`;
  }).join('\n\n');

  const systemPrompt = `
You are a professional website copy reviewer. Review the website copy for quality issues.

Business context:
- Business: ${businessBrief?.businessName}
- Industry: ${businessBrief?.industry}
- Summary: ${businessBrief?.briefSummary}

Return a JSON array of issues found. Each issue:
{
  "pageId": "<exact page id>",
  "pageName": "<page title>",
  "sectionName": "<field label>",
  "issueText": "<description of the problem>",
  "issueType": "grammar" | "content",
  "fixedContent": "<corrected version>",
  "reasoning": "<brief reason>"
}

Only flag real issues: grammar errors, factual inconsistencies, brand voice violations,
missing CTAs on key pages, or content that contradicts the business brief.
Return an empty array [] if no issues are found.
Return ONLY the JSON array, no other text.
`.trim();

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: systemPrompt,
      messages: [{ role: 'user', content: canvasText }],
    }),
  });

  if (!res.ok) throw new Error(`Claude API error: ${res.status}`);
  const data = await res.json();
  const raw = data.content?.[0]?.text ?? '[]';

  try {
    const cleaned = raw.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned) as StructuralIssue[];
  } catch {
    return [];
  }
}

// ─── Handler ──────────────────────────────────────────────────────────────────

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { payloadOrderId, orderId } = req.body;
  const id = payloadOrderId ?? orderId;
  if (!id) return res.status(400).json({ error: 'Missing payloadOrderId' });

  try {
    const order = await payload.findByID({
      collection: 'canvas-orders',
      id: id,
      overrideAccess: true,
    });

    if (!order) return res.status(404).json({ error: 'Order not found' });

    // Run both checks in parallel
    const [structuralIssues, contentIssues] = await Promise.all([
      Promise.resolve(runStructuralChecks(order.pages ?? [])),
      runContentReview(order.pages ?? [], order.businessBrief),
    ]);

    const allIssues = [...structuralIssues, ...contentIssues].map((issue) => ({
      ...issue,
      resolution: 'pending',
      rejectionReason: '',
    }));

    // Write issues back to the order's reviewReport
    await payload.update({
      collection: 'canvas-orders',
      id: id,
      overrideAccess: true,
      data: {
        reviewReport: {
          issues: allIssues,
          completedAt: new Date().toISOString(),
        },
      },
    });

    return res.status(200).json({
      issueCount: allIssues.length,
      passed: allIssues.length === 0,
    });

  } catch (err) {
    console.error('[review] Error:', err);
    return res.status(500).json({ error: 'Review failed' });
  }
}
