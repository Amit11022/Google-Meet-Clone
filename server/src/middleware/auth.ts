import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { UserDTO, UserRole } from '@meeting-point/shared';
import { env } from '../config/env.js';

export interface AuthTokenPayload {
  sub: string;
  name: string;
  email?: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: UserDTO;
    }
  }
}

export function signAuthToken(user: UserDTO): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    name: user.name,
    role: user.role,
    ...(user.email ? { email: user.email } : {}),
  };

  const expiresIn = user.role === 'guest' ? env.GUEST_JWT_EXPIRES_IN : env.JWT_EXPIRES_IN;
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: expiresIn as jwt.SignOptions['expiresIn'] });
}

export function verifyAuthToken(token: string): UserDTO {
  const decoded = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
  if (!decoded || typeof decoded.sub !== 'string' || typeof decoded.name !== 'string') {
    throw new Error('Invalid token payload');
  }
  return {
    id: decoded.sub,
    name: decoded.name,
    email: decoded.email,
    role: decoded.role === 'user' ? 'user' : 'guest',
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication token required.' } });
    return;
  }
  try {
    req.user = verifyAuthToken(token);
    next();
  } catch {
    res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token.' } });
  }
}
