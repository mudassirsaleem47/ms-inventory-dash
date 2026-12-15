// All settings come from environment variables (server/.env). See .env.example.
const required = (name, fallback) => {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing environment variable ${name} (see server/.env.example)`);
  return v;
};

export const config = {
  env: process.env.NODE_ENV || 'development',
  // API_PORT, not PORT: tools and hosts often set PORT for the web app, which would clash
  port: Number(process.env.API_PORT || 4000),
  mongoUri: process.env.MONGODB_URI || '',
  // Database name inside the cluster (used even when the URI has none, which would mean "test")
  mongoDb: process.env.MONGODB_DB || 'ms-printer',
  jwtSecret: required('JWT_SECRET', process.env.NODE_ENV === 'test' ? 'test-secret' : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  // Frontend origins allowed to call the API (comma separated)
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173').split(',').map((s) => s.trim()),
  currency: process.env.CURRENCY || 'PKR',
  businessName: process.env.BUSINESS_NAME || 'MS Printers',
};
