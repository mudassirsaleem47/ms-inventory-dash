import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User, ROLES } from '../models/User.js';
import { requireAuth, requireRole, signToken } from '../middleware/auth.js';
import { HttpError, notFound, parse } from '../lib/http.js';

export const authRouter = Router();

// Slow down password guessing: 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in a few minutes.' } });

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(z.object({ email: z.string().email(), password: z.string().min(1) }), req.body);
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user || !user.active || !(await user.checkPassword(password))) {
    throw new HttpError(401, 'Incorrect email or password');
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

authRouter.post('/change-password', requireAuth, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8) }), req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.checkPassword(body.currentPassword))) throw new HttpError(400, 'Current password is incorrect');
  await user.setPassword(body.newPassword);
  await user.save();
  res.json({ ok: true });
});

// ---- Staff accounts (owner only) ----
export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole('owner'));

const userBody = z.object({
  name: z.string().trim().min(2),
  email: z.string().email(),
  role: z.enum(ROLES).default('staff'),
  phone: z.string().trim().optional(),
  password: z.string().min(8),
});

usersRouter.get('/', async (_req, res) => {
  const users = await User.find().sort({ createdAt: 1 });
  res.json({ users: users.map((u) => u.toPublic()) });
});

usersRouter.post('/', async (req, res) => {
  const body = parse(userBody, req.body);
  const user = new User({ name: body.name, email: body.email, role: body.role, phone: body.phone });
  await user.setPassword(body.password);
  await user.save();
  res.status(201).json({ user: user.toPublic() });
});

usersRouter.patch('/:id', async (req, res) => {
  const body = parse(userBody.partial(), req.body);
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('User');
  if (String(user._id) === String(req.user._id) && (body.role && body.role !== 'owner')) {
    throw new HttpError(400, 'You cannot remove your own owner role');
  }
  const { password, ...rest } = body;
  Object.assign(user, rest);
  if (password) await user.setPassword(password);
  if ('active' in req.body) user.active = Boolean(req.body.active);
  await user.save();
  res.json({ user: user.toPublic() });
});
