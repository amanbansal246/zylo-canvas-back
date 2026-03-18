import type { CollectionConfig } from 'payload/types';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { isEditor, isDesignerOrEditor } from '../access';
import { onCanvasLocked, onCanvasSubmitted, syncPlainValue } from '../hooks/canvasHooks';

// ─── Field type options matching the PRD rendering spec ───────────────────────
const FIELD_TYPE_OPTIONS = [
  { label: 'Meta Title',        value: 'meta_title'       },
  { label: 'Meta Description',  value: 'meta_description' },
  { label: 'Hero Title',        value: 'hero_title'       },
  { label: 'Hero Description',  value: 'hero_description' },
  { label: 'Heading H1',        value: 'heading_h1'       },
  { label: 'Heading H2',        value: 'heading_h2'       },
  { label: 'Heading H3',        value: 'heading_h3'       },
  { label: 'Heading H4',        value: 'heading_h4'       },
  { label: 'Heading H5',        value: 'heading_h5'       },
  { label: 'Heading H6',        value: 'heading_h6'       },
  { label: 'Body Content',      value: 'body_content'     },
  { label: 'CTA',               value: 'cta'              },
];

export const CanvasOrders: CollectionConfig = {
  slug: 'canvas-orders',

  access: {
    read:   isDesignerOrEditor,
    create: isEditor,
    update: isEditor,
    delete: isAdmin => false, // orders are never deleted, only submitted
  },

  hooks: {
    afterChange: [onCanvasLocked, onCanvasSubmitted, syncPlainValue],
  },

  fields: [
    // ── Identity ──────────────────────────────────────────────────────────────
    {
      name: 'buzzboardOrderId',
      type: 'text',
      required: true,
      unique: true,
      admin: { description: 'Foreign key — links back to BuzzBoard order' },
    },
    {
      name: 'orderId',
      type: 'text',
      required: true,
      admin: { description: 'Display ID e.g. PWS-987872' },
    },
    {
      name: 'tier',
      type: 'select',
      options: ['Free-Starter', 'Essentials', 'WooCommerce', 'Standard', 'Deluxe'],
      defaultValue: 'Standard',
    },
    {
      name: 'status',
      type: 'select',
      options: [
        { label: 'Draft',     value: 'draft'     },
        { label: 'Locked',    value: 'locked'    },
        { label: 'Submitted', value: 'submitted' },
      ],
      defaultValue: 'draft',
      required: true,
    },

    // ── Business brief ────────────────────────────────────────────────────────
    {
      name: 'businessBrief',
      type: 'group',
      fields: [
        { name: 'businessName',  type: 'text'     },
        { name: 'industry',      type: 'text'     },
        { name: 'briefSummary',  type: 'textarea' },
        {
          name: 'sitemap',
          type: 'array',
          fields: [{ name: 'pageTitle', type: 'text' }],
        },
      ],
    },

    // ── Page input (per-page SEO + copywriting inputs) ─────────────────────
    {
      name: 'pageInputs',
      type: 'array',
      fields: [
        { name: 'pageTitle',          type: 'text' },
        { name: 'primaryKeywords',    type: 'text' },
        { name: 'secondaryKeywords',  type: 'text' },
        { name: 'copywritingType',    type: 'text' },
        { name: 'pointOfView',        type: 'text' },
        { name: 'customerAction',     type: 'text' },
        { name: 'pageInstructions',   type: 'textarea' },
      ],
    },

    // ── Pages → sections → fields ─────────────────────────────────────────
    // This is the core canvas content. Each field value is stored as
    // Lexical rich text JSON — preserving bold, italic, color, etc.
    {
      name: 'pages',
      type: 'array',
      required: true,
      fields: [
        { name: 'pageId',     type: 'text', required: true },
        { name: 'pageNumber', type: 'number', required: true },
        { name: 'pageTitle',  type: 'text', required: true },
        {
          name: 'fields',
          type: 'array',
          fields: [
            { name: 'fieldId',    type: 'text',   required: true },
            {
              name: 'type',
              type: 'select',
              options: FIELD_TYPE_OPTIONS,
              required: true,
            },
            { name: 'label',      type: 'text',   required: true },
            { name: 'constraint', type: 'text'    },
            // ── THE KEY DIFFERENCE vs BuzzBoard ──────────────────────────
            // Value is stored as Lexical rich text JSON.
            // Bold, italic, color, highlight — all preserved.
            // Serialisers convert to HTML or plain text for other contexts.
            {
              name: 'value',
              type: 'richText',
              editor: lexicalEditor({
                features: ({ defaultFeatures }) => [
                  ...defaultFeatures,
                  // All features needed per PRD p.19
                ],
              }),
            },
            // Plain text mirror — kept in sync automatically via hook.
            // Used for: AI prompt context, BuzzBoard submission, word count.
            { name: 'plainValue', type: 'textarea', admin: { readOnly: true } },
          ],
        },
      ],
    },

    // ── Sitemap sections (for left panel navigation) ──────────────────────
    {
      name: 'sitemapSections',
      type: 'array',
      fields: [
        { name: 'pageTitle', type: 'text' },
        {
          name: 'items',
          type: 'array',
          fields: [{ name: 'label', type: 'text' }],
        },
      ],
    },

    // ── Review report (generated post-lock) ───────────────────────────────
    {
      name: 'reviewReport',
      type: 'group',
      admin: { condition: (data) => data.status !== 'draft' },
      fields: [
        { name: 'completedAt', type: 'date'   },
        { name: 'passedAt',    type: 'date'   },
        { name: 'reviewedBy',  type: 'relationship', relationTo: 'users' },
        {
          name: 'issues',
          type: 'array',
          fields: [
            { name: 'pageId',       type: 'text'     },
            { name: 'pageName',     type: 'text'     },
            { name: 'sectionName',  type: 'text'     },
            { name: 'issueText',    type: 'textarea' },
            { name: 'fixedContent', type: 'textarea' },
            { name: 'reasoning',    type: 'text'     },
            { name: 'issueType',    type: 'select',
              options: ['structural', 'grammar', 'mapping', 'content'] },
            { name: 'resolution',   type: 'select',
              options: ['pending', 'resolved', 'rejected'] },
            { name: 'rejectionReason', type: 'text'  },
          ],
        },
      ],
    },

    // ── Metadata ──────────────────────────────────────────────────────────
    { name: 'wordCount',  type: 'number', defaultValue: 0 },
    { name: 'assignedTo', type: 'relationship', relationTo: 'users' },
    { name: 'lockedAt',   type: 'date' },
    { name: 'submittedAt',type: 'date' },
  ],
};
