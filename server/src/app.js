// The Express app (no listening here, so tests can use it directly).
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { config } from './config.js';
import { errorHandler, HttpError } from './lib/http.js';
import { requireAuth } from './middleware/auth.js';
import { authRouter, usersRouter } from './routes/auth.js';
import { productTypesRouter, customersRouter } from './routes/catalog.js';
import { inventoryRouter } from './routes/inventory.js';
import { ordersRouter } from './routes/orders.js';
import { paymentsRouter, expensesRouter, reportsRouter } from './routes/finance.js';
import { ratesRouter } from './routes/rates.js';
import { activityRouter } from './routes/activity.js';
import { activityLog } from './lib/activity.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind a cloud load balancer
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: false }));
  app.use(express.json({ limit: '1mb' }));
  if (config.env !== 'test') app.use(morgan('dev'));
  app.use('/api', activityLog); // writes the activity log for every change

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, business: config.businessName, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  // Everything below needs a signed-in user
  app.use('/api', requireAuth);
  app.use('/api/product-types', productTypesRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/expenses', expensesRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/rates', ratesRouter);
  app.use('/api/activity', activityRouter);

  app.use('/api', (_req, _res) => { throw new HttpError(404, 'No such API endpoint'); });
  app.use(errorHandler);
  return app;
}
