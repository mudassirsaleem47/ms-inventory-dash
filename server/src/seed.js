// Fill the database with MS Printer's product types, starting stock and the owner account.
// Safe to run again: it only adds what is missing. `npm run seed -- --demo` also adds
// sample customers and orders for trying the app.
import { config } from './config.js';
import { connectDB, disconnectDB } from './db.js';
import { seedDatabase } from './seeder.js';

const demo = process.argv.includes('--demo');
await connectDB(config.mongoUri, config.mongoDb);
const report = await seedDatabase({ demo });
console.log(report);
await disconnectDB();
