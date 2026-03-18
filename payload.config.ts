import { buildConfig } from 'payload/config';
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { webpackBundler } from '@payloadcms/bundler-webpack';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import path from 'path';

import { Users }        from './payload/collections/Users';
import { CanvasOrders } from './payload/collections/CanvasOrders';
import { Comments }     from './payload/collections/Comments';
import { Feedback }     from './payload/collections/Feedback';
import { Blogs }        from './payload/collections/Blogs';

export default buildConfig({
  // ── API microservice — no dashboard UI in this project ────────────────────
  // Payload admin lives at /admin. Angular app is served separately.
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:3100',
  admin: {
    user:    Users.slug,
    bundler: webpackBundler(),
    meta:    { titleSuffix: '— Zylo Canvas API' },
  },

  // ── MongoDB (self-hosted) ─────────────────────────────────────────────────
  db: mongooseAdapter({
    url: process.env.MONGODB_URI ?? '',
  }),

  // ── Default rich text editor ───────────────────────────────────────────────
  editor: lexicalEditor({}),

  // ── Collections ───────────────────────────────────────────────────────────
  collections: [
    Users,
    CanvasOrders,
    Comments,
    Feedback,
    Blogs,
  ],

  // ── TypeScript type generation ─────────────────────────────────────────────
  // Run `npm run generate:types` after any schema change.
  typescript: {
    outputFile: path.resolve(__dirname, 'src/types/payload-types.ts'),
  },

  // ── CORS ───────────────────────────────────────────────────────────────────
  // Allow the Angular app origin and the API service's own origin.
  // ANGULAR_APP_URL can be comma-separated for multiple origins.
  cors: [
    process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:3100',
    ...(process.env.ANGULAR_APP_URL ?? '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  ],

  // ── Rate limiting ──────────────────────────────────────────────────────────
  rateLimit: {
    max:    2000,
    window: 15 * 60 * 1000, // 15 minutes
  },
});
