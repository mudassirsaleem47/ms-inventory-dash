// Start the API, then connect to MongoDB (Atlas). If the database can't be reached yet
// (internet down, IP not allowed in Atlas…), keep the API up and retry every 15 seconds;
// /api/health shows "db": "disconnected" until it connects.
import { config } from './config.js';
import { connectDB } from './db.js';
import { createApp } from './app.js';

createApp().listen(config.port, () => {
  console.log(`${config.businessName} API running on http://localhost:${config.port}`);
});

async function connectWithRetry() {
  try {
    await connectDB(config.mongoUri, config.mongoDb);
    console.log('Connected to MongoDB');
  } catch (err) {
    const reason = String(err?.message || err).split('\n')[0].replace(/mongodb(\+srv)?:\/\/\S+/g, '<uri>').slice(0, 200);
    console.error(`Could not connect to MongoDB (${reason}). Trying again in 15 seconds…`);
    setTimeout(connectWithRetry, 15000);
  }
}
connectWithRetry();
