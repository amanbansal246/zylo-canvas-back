const { withPayload } = require('@payloadcms/next-payload');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // This microservice serves only API routes — no UI pages.
  // The Angular app handles all frontend rendering.
  // Disable the default Next.js 404 page for cleanliness.
};

module.exports = withPayload(nextConfig);
