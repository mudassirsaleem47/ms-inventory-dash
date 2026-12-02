// Run the API against a temporary in-memory MongoDB (no Atlas needed).
// Data is lost when it stops. Seeds the shop data plus demo orders on start.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { config } from './config.js';
import { connectDB } from './db.js';
import { createApp } from './app.js';
import { seedDatabase } from './seeder.js';

const mongo = await MongoMemoryServer.create();
await connectDB(mongo.getUri('ms-printer'));
console.log('Seeded:', await seedDatabase({ demo: true }));
const server = createApp().listen(config.port, () => {
  console.log(`${config.businessName} API (in-memory MongoDB) on http://localhost:${config.port}`);
});

const stop = async () => { server.close(); await mongo.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
