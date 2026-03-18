import type { CollectionConfig } from 'payload/types';
import { isEditor } from '../access';

export const Feedback: CollectionConfig = {
  slug: 'feedback',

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
    {
      name: 'type',
      type: 'select',
      options: [
        { label: 'Contextual (selection)', value: 'contextual' },
        { label: 'Global (order rating)',  value: 'global'     },
      ],
      required: true,
    },
    // Contextual feedback fields
    { name: 'pageId',        type: 'text'   },
    { name: 'fieldId',       type: 'text'   },
    { name: 'selectionText', type: 'text'   },
    {
      name: 'reaction',
      type: 'select',
      options: [
        { label: 'Thumbs up',   value: 'up'   },
        { label: 'Thumbs down', value: 'down' },
      ],
    },
    { name: 'feedbackText', type: 'textarea' },
    // Global feedback fields
    {
      name: 'starRating',
      type: 'number',
      min: 1,
      max: 5,
      admin: { condition: (data) => data.type === 'global' },
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'users',
      required: true,
    },
  ],

  timestamps: true,
};
