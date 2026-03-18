// ─── Lexical serialisers ──────────────────────────────────────────────────────
// Converts Payload's Lexical JSON to plain text or HTML.
// Used in: AI prompt context, BuzzBoard submission, PDF export, word count.

type LexicalNode = {
  type: string;
  text?: string;
  format?: number;
  children?: LexicalNode[];
  tag?: string;
  listType?: string;
  value?: number;
  url?: string;
};

// Format bitmask values from Lexical
const IS_BOLD      = 1;
const IS_ITALIC    = 2;
const IS_UNDERLINE = 8;
const IS_STRIKETHROUGH = 4;
const IS_CODE      = 16;

// ─── Plain text serialiser ────────────────────────────────────────────────────
// Strips all formatting. Used for AI prompts and BuzzBoard submission.

function nodeToPlainText(node: LexicalNode): string {
  if (!node) return '';

  if (node.type === 'text') {
    return node.text ?? '';
  }

  if (node.type === 'linebreak') return '\n';

  if (!node.children?.length) return '';

  const childText = node.children.map(nodeToPlainText).join('');

  // Add newlines for block-level nodes
  switch (node.type) {
    case 'paragraph':
    case 'heading':
    case 'listitem':
      return childText + '\n';
    case 'list':
      return childText;
    default:
      return childText;
  }
}

export function serializeToPlainText(lexicalJSON: any): string {
  if (!lexicalJSON) return '';

  // Handle both stored Payload format and raw Lexical format
  const root = lexicalJSON?.root ?? lexicalJSON;
  if (!root?.children) return '';

  return root.children
    .map(nodeToPlainText)
    .join('')
    .replace(/\n{3,}/g, '\n\n') // collapse excessive newlines
    .trim();
}

// ─── HTML serialiser ──────────────────────────────────────────────────────────
// Preserves formatting. Used for PDF export and designer view.

function nodeToHTML(node: LexicalNode): string {
  if (!node) return '';

  if (node.type === 'text') {
    let text = escapeHTML(node.text ?? '');
    const fmt = node.format ?? 0;
    if (fmt & IS_BOLD)          text = `<strong>${text}</strong>`;
    if (fmt & IS_ITALIC)        text = `<em>${text}</em>`;
    if (fmt & IS_UNDERLINE)     text = `<u>${text}</u>`;
    if (fmt & IS_STRIKETHROUGH) text = `<s>${text}</s>`;
    if (fmt & IS_CODE)          text = `<code>${text}</code>`;
    return text;
  }

  if (node.type === 'linebreak') return '<br>';

  const children = (node.children ?? []).map(nodeToHTML).join('');

  switch (node.type) {
    case 'paragraph':
      return `<p>${children}</p>`;
    case 'heading':
      return `<${node.tag ?? 'h2'}>${children}</${node.tag ?? 'h2'}>`;
    case 'list':
      return node.listType === 'number'
        ? `<ol>${children}</ol>`
        : `<ul>${children}</ul>`;
    case 'listitem':
      return `<li>${children}</li>`;
    case 'link':
      return `<a href="${escapeHTML(node.url ?? '')}">${children}</a>`;
    case 'quote':
      return `<blockquote>${children}</blockquote>`;
    default:
      return children;
  }
}

export function serializeToHTML(lexicalJSON: any): string {
  if (!lexicalJSON) return '';
  const root = lexicalJSON?.root ?? lexicalJSON;
  if (!root?.children) return '';
  return root.children.map(nodeToHTML).join('');
}

function escapeHTML(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── Plain text → Lexical JSON ────────────────────────────────────────────────
// Used when BuzzBoard's generated content (plain strings) is pushed
// into Payload for the first time via the webhook.

export function plainTextToLexical(text: string): object {
  const paragraphs = text
    .split(/\n+/)
    .filter(Boolean)
    .map((line) => ({
      type: 'paragraph',
      version: 1,
      children: [{ type: 'text', text: line, version: 1, format: 0 }],
    }));

  return {
    root: {
      type: 'root',
      version: 1,
      children: paragraphs.length
        ? paragraphs
        : [{ type: 'paragraph', version: 1, children: [{ type: 'text', text: '', version: 1, format: 0 }] }],
    },
  };
}
