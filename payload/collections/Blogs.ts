import type { CollectionConfig } from 'payload/types';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { isEditor } from '../access';

export const Blogs: CollectionConfig = {
  slug: 'blogs',

  access: {
    read:   isEditor,
    create: isEditor,
    update: isEditor,
    delete: ({ req: { user } }) => user?.role === 'admin',
  },

  fields: [
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'canvas-orders',
      required: true,
    },
    { name: 'blogNumber', type: 'number',  required: true },
    { name: 'title',      type: 'text',    required: true },
    { name: 'titleLexical', type: 'json' },
    { name: 'category',   type: 'text'    },
    { name: 'categoryLexical', type: 'json' },
    {
      name: 'content',
      type: 'richText',
      editor: lexicalEditor({}),
    },
    { name: 'plainContent', type: 'textarea', admin: { readOnly: true } },
    { name: 'locked',     type: 'checkbox', defaultValue: false },
    {
      name: 'lockedAt',
      type: 'date',
      admin: { condition: (data) => data.locked },
    },
  ],

  timestamps: true,
};
