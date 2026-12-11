// Vercel Function entry point. All /api/* requests are rewritten here (see vercel.json).
// The Express app is bundled by `npm run build` into server/dist.
import app from '../server/dist/app.js';

export default app;
