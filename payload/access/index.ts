import type { Access } from 'payload/types';

// Canvas editors and admins can read/write orders
export const isEditor: Access = ({ req: { user } }) =>
  Boolean(user && ['editor', 'admin', 'designer'].includes(user.role));

export const isAdmin: Access = ({ req: { user } }) =>
  Boolean(user && user.role === 'admin');

// Designers can only read submitted orders
export const isDesignerOrEditor: Access = ({ req: { user } }) =>
  Boolean(user && ['editor', 'admin', 'designer'].includes(user.role));

// Users can only read/write their own comments
export const isOwnerOrAdmin: Access = ({ req: { user }, id }) => {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return { author: { equals: user.id } };
};
