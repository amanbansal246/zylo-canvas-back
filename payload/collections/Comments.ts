import type { CollectionConfig } from 'payload/types';
import { isEditor, isOwnerOrAdmin } from '../access';

export const Comments: CollectionConfig = {
  slug: 'comments',

  access: {
    read:   isEditor,
    create: isEditor,
    update: isOwnerOrAdmin,
    delete: isOwnerOrAdmin,
  },

  fields: [
    {
      name: 'order',
      type: 'relationship',
      relationTo: 'canvas-orders',
      required: true,
    },
    { name: 'pageId',        type: 'text', required: true },
    { name: 'fieldId',       type: 'text', required: true },
    { name: 'selectionText', type: 'text'     },
    { name: 'startOffset',   type: 'number'   },
    { name: 'endOffset',     type: 'number'   },
    { name: 'body',          type: 'textarea', required: true },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      required: true,
    },
    { name: 'resolvedAt', type: 'date' },
  ],

  timestamps: true, // createdAt + updatedAt auto-added
};
