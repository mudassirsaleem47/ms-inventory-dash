// Vercel Function for the whole API. vercel.json rewrites every /api/* request here, and
// the Express app from server/ handles it on its original path (e.g. /api/orders).
// The dashboard and the API deploy together as one Vercel project.
export { default } from '../server/src/vercel.js';
