import dns from 'node:dns/promises';
import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

// A mongodb+srv:// address needs a DNS SRV lookup (server list) and a TXT lookup (options).
// Some routers and ISPs drop TXT lookups, so when that fails we look up the SRV record
// ourselves and connect with a plain mongodb:// list of the same servers instead.
async function srvFallbackUri(uri) {
  const u = new URL(uri.replace(/^mongodb\+srv:/, 'http:'));
  const records = await dns.resolveSrv(`_mongodb._tcp.${u.hostname}`);
  const hosts = records.map((r) => `${r.name}:${r.port}`).join(',');
  const params = new URLSearchParams(u.search);
  if (!params.has('tls') && !params.has('ssl')) params.set('tls', 'true');
  if (!params.has('authSource')) params.set('authSource', 'admin'); // what Atlas' TXT record would add
  const auth = u.username ? `${u.username}:${u.password}@` : '';
  return `mongodb://${auth}${hosts}${u.pathname || '/'}?${params}`;
}

const isDnsTxtProblem = (err) => /queryTxt|ETIMEOUT|ENOTFOUND|ESERVFAIL|ECONNREFUSED.*53/i.test(`${err?.message} ${err?.cause?.message || ''}`);

export async function connectDB(uri, dbName) {
  if (!uri) throw new Error('MONGODB_URI is not set. Put your MongoDB Atlas connection string in server/.env');
  const opts = { serverSelectionTimeoutMS: 15000, ...(dbName ? { dbName } : {}) };
  try {
    await mongoose.connect(uri, opts);
  } catch (err) {
    if (!uri.startsWith('mongodb+srv://') || !isDnsTxtProblem(err)) throw err;
    console.warn('DNS TXT lookup for the Atlas address failed; connecting with the server list instead');
    await mongoose.connect(await srvFallbackUri(uri), opts);
  }
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
