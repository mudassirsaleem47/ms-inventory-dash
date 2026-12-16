// The activity log for the owner: who did what and when, newest first.
import { Router } from 'express';
import { Activity, ACTIVITY_AREAS } from '../models/Activity.js';
import { User } from '../models/User.js';
import { requireRole } from '../middleware/auth.js';
import { escapeRegex, paging } from '../lib/http.js';

export const activityRouter = Router();
activityRouter.use(requireRole('owner'));

// GET /api/activity?user=&area=&q=&from=2026-12-01&to=2026-12-16&page=
activityRouter.get('/', async (req, res) => {
  const { page, limit, skip } = paging(req.query, { max: 100, def: 50 });
  const filter = {};
  if (req.query.user) filter.user = req.query.user;
  if (req.query.area && ACTIVITY_AREAS.includes(req.query.area)) filter.area = req.query.area;
  if (req.query.from || req.query.to) {
    filter.at = {};
    if (req.query.from) filter.at.$gte = new Date(req.query.from);
    if (req.query.to) { const to = new Date(req.query.to); to.setHours(23, 59, 59, 999); filter.at.$lte = to; }
  }
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(String(req.query.q)), 'i');
    filter.$or = [{ summary: rx }, { ref: rx }, { userName: rx }];
  }
  const [entries, total, users] = await Promise.all([
    Activity.find(filter).sort({ at: -1 }).skip(skip).limit(limit),
    Activity.countDocuments(filter),
    User.find().sort({ name: 1 }).select('name role'),
  ]);
  res.json({ entries, total, page, limit, users: users.map((u) => ({ id: u._id, name: u.name, role: u.role })), areas: ACTIVITY_AREAS });
});
