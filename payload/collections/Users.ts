import type { CollectionConfig } from 'payload/types';

export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    tokenExpiration: 7200, // 2 hours
    cookies: {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    },
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'role',
      type: 'select',
      options: [
        { label: 'Admin',    value: 'admin'    },
        { label: 'Editor',   value: 'editor'   },
        { label: 'Designer', value: 'designer' },
      ],
      defaultValue: 'editor',
      required: true,
    },
  ],
};
