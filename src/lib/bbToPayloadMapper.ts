import { plainTextToLexical } from '../../payload/lib/lexicalSerializers';

// ─── Maps BuzzBoard's generated order payload → Payload CanvasOrder ───────────
//
// This is the ONE file that knows about BuzzBoard's field naming conventions.
// Everything downstream in the canvas uses Payload's clean internal schema.
//
// Derived from real BuzzBoard sample order (EA Virtual And Mobile Tax Services).
// Key observations from the real payload:
//
//  1. The top-level payload is a JSON array of page objects — NOT wrapped in
//     a { pages: [...] } envelope. The webhook body IS the array.
//
//  2. Field names ARE the label strings, with constraints embedded in the key:
//       "Meta Title (30 to 60 Characters)"
//       "Hero Title (20 to 70 Characters)"
//       "H1 (30 to 70 Characters)"
//     The constraint is parsed out of the key name automatically.
//
//  3. "Sections" is a nested array of { H2 Heading, H2 Content } objects.
//     H2 Content can be either a plain string OR an array of bullet strings.
//     Both cases flatten into individual canvas fields.
//
//  4. CTA values embed destination hints in parentheses:
//       "Spark Our Next Chat (Button to Contact us Page)"
//     Stored as-is — canvas renders the full string for the editor to review.
//
//  5. Contact page H1 Content is an instruction ("Just display the email...")
//     not copy. Stored as-is — editor handles it on the canvas.
//
//  6. Gallery page has no Sections — only H1 + H1 Content.
//
//  7. Blog page follows the same shape as About / Services / Gallery.

// ─── Raw BuzzBoard types (as actually received) ───────────────────────────────

interface BBSection {
  'H2 Heading': string;
  'H2 Content': string | string[];
}

interface BBPage {
  'Page Name': string;
  'Hero Title (20 to 70 Characters)'?: string;
  'Hero Text (50 to 100 Characters)'?: string;
  'Hero CTA'?: string;
  'Sections'?: BBSection[];
  'Header'?: string;
  'Leading Sentence'?: string;
  'CTA Button'?: string;
  // Meta, H1, and other constraint-keyed fields resolved dynamically below
  [key: string]: unknown;
}

// ─── Mapped output types (Payload's internal schema) ──────────────────────────

export interface MappedField {
  fieldId:    string;
  type:       string;
  label:      string;       // display label shown on canvas
  constraint: string;       // e.g. "30–60 characters" parsed from key name
  value:      object;       // Lexical JSON
  plainValue: string;       // plain text mirror for AI prompts + BuzzBoard submit
}

export interface MappedPage {
  pageId:     string;
  pageNumber: number;
  pageTitle:  string;
  fields:     MappedField[];
}

export interface MappedCanvasOrder {
  buzzboardOrderId: string;
  orderId:          string;
  tier:             string;
  status:           'draft';
  businessBrief: {
    businessName: string;
    industry:     string;
    briefSummary: string;
    sitemap:      { pageTitle: string }[];
  };
  pages:           MappedPage[];
  sitemapSections: { pageTitle: string; items: { label: string }[] }[];
  wordCount:       number;
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export function mapBuzzBoardToPayload(
  raw: any,
  meta?: {
    buzzboardOrderId?: string;
    orderId?:          string;
    tier?:             string;
    businessName?:     string;
    industry?:         string;
    briefSummary?:     string;
  }
): MappedCanvasOrder {

  // BuzzBoard sends the array as the webhook body directly.
  // Also handle { pages: [...] } or { content: [...] } wrappers just in case.
  const bbPages: BBPage[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw.pages)   ? raw.pages
    : Array.isArray(raw.content) ? raw.content
    : [];

  const pages = bbPages.map((page, idx) => mapPage(page, idx));

  const sitemapSections = pages.map((page) => ({
    pageTitle: page.pageTitle,
    items: page.fields.map((f) => ({ label: f.label })),
  }));

  const allText   = pages.flatMap((p) => p.fields.map((f) => f.plainValue)).join(' ');
  const wordCount = allText.trim().split(/\s+/).filter(Boolean).length;

  return {
    buzzboardOrderId: meta?.buzzboardOrderId ?? String(raw.id ?? raw.order_id ?? 'unknown'),
    orderId:          meta?.orderId          ?? String(raw.display_id ?? raw.order_number ?? raw.id ?? 'unknown'),
    tier:             meta?.tier             ?? raw.tier ?? 'Standard',
    status:           'draft',
    businessBrief: {
      businessName: meta?.businessName ?? raw.business_name ?? raw.businessName ?? '',
      industry:     meta?.industry     ?? raw.industry      ?? '',
      briefSummary: meta?.briefSummary ?? raw.summary       ?? raw.briefSummary ?? '',
      sitemap:      pages.map((p) => ({ pageTitle: p.pageTitle })),
    },
    pages,
    sitemapSections,
    wordCount,
  };
}

// ─── Map a single page ────────────────────────────────────────────────────────

function mapPage(page: BBPage, idx: number): MappedPage {
  const pageTitle = (page['Page Name'] as string) ?? `Page ${idx + 1}`;
  const pageId    = `page-${idx + 1}-${slugify(pageTitle)}`;
  const fields: MappedField[] = [];
  let   fIdx = 0;

  const push = (
    type:       string,
    label:      string,
    constraint: string,
    value:      string
  ) => {
    if (!value.trim()) return; // skip empty fields
    fields.push({
      fieldId:    `${pageId}-f${fIdx++}`,
      type,
      label,
      constraint,
      value:      plainTextToLexical(value),
      plainValue: value,
    });
  };

  // ── Meta fields (all pages) ──────────────────────────────────────────────
  const metaTitle = extractByPrefix(page, 'Meta Title');
  if (metaTitle) push('meta_title', 'META TITLE', metaTitle.constraint, metaTitle.value);

  const metaDesc = extractByPrefix(page, 'Meta Description');
  if (metaDesc) push('meta_description', 'META DESCRIPTION', metaDesc.constraint, metaDesc.value);

  // ── Hero fields (Home page) ──────────────────────────────────────────────
  const heroTitle = extractByPrefix(page, 'Hero Title');
  if (heroTitle) push('hero_title', 'HERO TITLE', heroTitle.constraint, heroTitle.value);

  const heroText = extractByPrefix(page, 'Hero Text');
  if (heroText) push('hero_description', 'HERO TEXT', heroText.constraint, heroText.value);

  if (typeof page['Hero CTA'] === 'string') {
    push('cta', 'HERO CTA', '', page['Hero CTA']);
  }

  // ── H1 (About, Services, Gallery, Contact, Blog) ────────────────────────
  const h1 = extractByPrefix(page, 'H1');
  if (h1) push('heading_h1', 'H1', h1.constraint, h1.value);

  if (typeof page['H1 Content'] === 'string') {
    push('body_content', 'H1 CONTENT', '', page['H1 Content']);
  }

  // ── Sections: array of { H2 Heading, H2 Content } ───────────────────────
  if (Array.isArray(page['Sections'])) {
    page['Sections'].forEach((section, sIdx) => {
      const n = sIdx + 1;

      if (section['H2 Heading']) {
        push('heading_h2', `H2 HEADING ${n}`, '', section['H2 Heading']);
      }

      if (section['H2 Content']) {
        const content = section['H2 Content'];
        // H2 Content is either a plain string or an array of bullet strings
        const flat = Array.isArray(content)
          ? content.join('\n')   // join bullets with newlines
          : content;
        push('body_content', `H2 CONTENT ${n}`, '', flat);
      }
    });
  }

  // ── Footer fields (most pages) ───────────────────────────────────────────
  if (typeof page['Header'] === 'string') {
    push('body_content', 'HEADER', '', page['Header']);
  }

  if (typeof page['Leading Sentence'] === 'string') {
    push('body_content', 'LEADING SENTENCE', '', page['Leading Sentence']);
  }

  if (typeof page['CTA Button'] === 'string') {
    push('cta', 'CTA BUTTON', '', page['CTA Button']);
  }

  return { pageId, pageNumber: idx + 1, pageTitle, fields };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * BuzzBoard embeds constraints directly in the key name:
 *   "Meta Title (30 to 60 Characters)"  →  label: "META TITLE", constraint: "30–60 characters"
 *   "H1 (30 to 70 Characters)"          →  label: "H1",         constraint: "30–70 characters"
 *
 * Finds the first key that starts with the given prefix (case-insensitive),
 * parses the constraint from the parenthetical, and returns both.
 */
function extractByPrefix(
  page: Record<string, unknown>,
  prefix: string
): { value: string; constraint: string } | null {
  const lprefix = prefix.toLowerCase();
  const key = Object.keys(page).find((k) => k.toLowerCase().startsWith(lprefix));
  if (!key) return null;

  const value = page[key];
  if (typeof value !== 'string' || !value.trim()) return null;

  const match      = key.match(/\((\d+)\s+to\s+(\d+)\s+characters?\)/i);
  const constraint = match ? `${match[1]}–${match[2]} characters` : '';

  return { value, constraint };
}

/**
 * Normalise a field type string for any edge cases where BuzzBoard may
 * send a separate type property (not used in current sample but kept
 * for forward compatibility with future BB API versions).
 */
export function normaliseFieldType(raw: string): string {
  const lower = raw.toLowerCase().trim();
  const map: Record<string, string> = {
    'meta title':       'meta_title',
    'meta_title':       'meta_title',
    'meta description': 'meta_description',
    'meta_description': 'meta_description',
    'hero title':       'hero_title',
    'hero_title':       'hero_title',
    'hero text':        'hero_description',
    'hero description': 'hero_description',
    'hero cta':         'cta',
    'h1':               'heading_h1',
    'heading h1':       'heading_h1',
    'heading_h1':       'heading_h1',
    'h2 heading':       'heading_h2',
    'heading h2':       'heading_h2',
    'heading_h2':       'heading_h2',
    'h2 content':       'body_content',
    'h1 content':       'body_content',
    'body content':     'body_content',
    'body_content':     'body_content',
    'content':          'body_content',
    'header':           'body_content',
    'leading sentence': 'body_content',
    'cta':              'cta',
    'cta button':       'cta',
  };
  return map[lower] ?? 'body_content';
}

function slugify(str: string): string {
  return str.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}
