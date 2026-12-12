import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from './db.ts';

export type PlatformRole =
  | 'super_admin'
  | 'admin'
  | 'trainer'
  | 'cyber_cafe_worker'
  | 'learner';

export interface VerifiedActor {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  role: PlatformRole;
  isGuest: boolean;
}

export interface AuthenticatedRequest extends Request {
  actor?: VerifiedActor;
}

const SESSION_COOKIE = 'hush_session';

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      try { return decodeURIComponent(part.slice(separator + 1).trim()); }
      catch { return null; }
    }
  }
  return null;
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function resolveRoleForActor(
  _uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): PlatformRole {
  if (emailVerified && email?.toLowerCase() === 'iremeairwanda@gmail.com') return 'super_admin';
  return 'cyber_cafe_worker';
}

function roleFromDatabase(role: string): PlatformRole {
  const roles: Record<string, PlatformRole> = {
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    TRAINER: 'trainer',
    CYBER_CAFE_WORKER: 'cyber_cafe_worker',
    LEARNER: 'learner',
  };
  return roles[role] ?? 'learner';
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 32 ? token : null;
}

export async function authenticateOptional(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const token = readCookie(req, SESSION_COOKIE) || extractBearerToken(req);
    if (token) {
      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      });
      if (session && session.expiresAt > new Date() && session.user.status === 'ACTIVE') {
        await prisma.session.update({
          where: { id: session.id },
          data: { lastSeenAt: new Date() },
        }).catch(() => undefined);
        req.actor = {
          uid: session.user.id,
          email: session.user.email,
          emailVerified: session.user.emailVerified,
          displayName: session.user.displayName,
          role: roleFromDatabase(session.user.role),
          isGuest: false,
        };
        next();
        return;
      }
    }
    const guestId =
      typeof req.headers['x-hush-session'] === 'string' &&
      /^[a-zA-Z0-9_-]{4,64}$/.test(req.headers['x-hush-session'])
        ? req.headers['x-hush-session']
        : `guest-${crypto.createHash('sha256').update(req.ip || 'local').digest('hex').slice(0, 12)}`;
    req.actor = {
      uid: guestId,
      email: null,
      emailVerified: false,
      displayName: 'Guest Workspace',
      role: 'cyber_cafe_worker',
      isGuest: true,
    };
    next();
  } catch (error) {
    console.error('[auth/session]', error);
    req.actor = {
      uid: 'guest-unavailable',
      email: null,
      emailVerified: false,
      displayName: 'Guest Workspace',
      role: 'cyber_cafe_worker',
      isGuest: true,
    };
    next();
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.actor || req.actor.isGuest || !req.actor.emailVerified) {
    res.status(401).json({
      code: 'unauthorized',
      message: 'Verified Google sign-in is required for this endpoint.',
    });
    return;
  }
  next();
}

export function requireRole(allowed: PlatformRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.actor || req.actor.isGuest || !req.actor.emailVerified) {
      res.status(401).json({ code: 'unauthorized', message: 'Verified sign-in is required.' });
      return;
    }
    if (!allowed.includes(req.actor.role)) {
      res.status(403).json({
        code: 'forbidden',
        message: 'Your role does not permit this administrative operation.',
      });
      return;
    }
    next();
  };
}

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), payment=()');
  next();
}

const rateBuckets = new Map<string, number[]>();

export function createRateLimiter(maxPerMinute = 45) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const key = req.actor?.uid || req.ip || 'anonymous';
    const now = Date.now();
    const windowStart = now - 60_000;
    const history = (rateBuckets.get(key) ?? []).filter((t) => t > windowStart);
    if (history.length >= maxPerMinute) {
      res.status(429).json({
        code: 'rate_limited',
        message: 'Rate limit exceeded. Please wait a few seconds before retrying.',
      });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    next();
  };
}

export function sanitizePlainText(input: string, maxLen = 4000): string {
  return input.replace(/\0/g, '').trim().slice(0, maxLen);
}
