// Entry point for Vercel (the "server" service in vercel.json). Vercel runs the exported
// Express app as a function, so there is no app.listen() here. The MongoDB connection is
// opened on the first request and reused by later requests while the function stays warm.
// Local development still uses src/index.js.
import express from 'express';
import mongoose from 'mongoose';
import { config } from './config.js';
import { connectDB } from './db.js';
import { createApp } from './app.js';

let connecting = null;

async function ensureDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!connecting) {
    connecting = connectDB(config.mongoUri, config.mongoDb).catch((err) => {
      connecting = null; // let the next request try again
      throw err;
    });
  }
  await connecting;
}

const app = express();
app.disable('x-powered-by');

// /api/health answers even when the database is down, so it shows the real state
app.use(async (req, res, next) => {
  if (req.path === '/api/health') return next();
  try {
    await ensureDB();
    return next();
  } catch (err) {
    console.error('MongoDB connection failed:', String(err?.message || err).split('\n')[0]);
    return res.status(503).json({ error: 'The database is not reachable right now. Please try again in a moment.' });
  }
});

app.use(createApp());

export default app;
