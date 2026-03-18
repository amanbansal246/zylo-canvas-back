import { nextHandler } from 'payload/dist/next/handler';
import payload from 'payload';

export default nextHandler(payload);

export const config = {
  api: { bodyParser: false },
};
