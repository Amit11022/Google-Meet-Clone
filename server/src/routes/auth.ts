import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import type { AuthResponseDTO, UserDTO } from '@meeting-point/shared';
import { UserModel } from '../models/User.js';
import { GuestSchema, LoginSchema, RegisterSchema } from '../validation/schemas.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';

export const authRouter = Router();

// Basic rate limiting against brute-force login/signup attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
});

authRouter.use(authLimiter);

authRouter.post('/register', async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Invalid registration data.',
      },
    });
    return;
  }

  const { name, email, password } = parsed.data;
  const existing = await UserModel.findOne({ email }).lean();
  if (existing) {
    res.status(409).json({
      error: { code: 'EMAIL_EXISTS', message: 'An account with this email already exists.' },
    });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await UserModel.create({ name, email, passwordHash });

  const user: UserDTO = {
    id: String(created._id),
    name: created.name,
    email: created.email,
    role: 'user',
  };
  const response: AuthResponseDTO = { token: signAuthToken(user), user };
  res.status(201).json(response);
});

authRouter.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
      },
    });
    return;
  }

  const { email, password } = parsed.data;
  const doc = await UserModel.findOne({ email });
  if (!doc) {
    res.status(401).json({
      error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' },
    });
    return;
  }

  const valid = await bcrypt.compare(password, doc.passwordHash);
  if (!valid) {
    res.status(401).json({
      error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' },
    });
    return;
  }

  const user: UserDTO = {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: 'user',
  };
  const response: AuthResponseDTO = { token: signAuthToken(user), user };
  res.json(response);
});

authRouter.post('/guest', (req, res) => {
  const parsed = GuestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Enter a valid display name.',
      },
    });
    return;
  }

  const user: UserDTO = {
    id: `guest-${crypto.randomUUID()}`,
    name: parsed.data.name,
    role: 'guest',
  };
  const response: AuthResponseDTO = { token: signAuthToken(user), user };
  res.status(201).json(response);
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
