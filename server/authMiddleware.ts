import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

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

type SessionPayload = {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  role: PlatformRole;
  exp: number;
};

const COOKIE_NAME = 'hush_session';
const BOOTSTRAP_ADMIN_EMAIL = (process.env.BOOTSTRAP_ADMIN_EMAIL || 'iremeairwanda@gmail.com').toLowerCase();

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

function sign(value: string): string {
  return crypto.createHmac('sha256', sessionSecret()).update(value).digest('base64url');
}

export function resolveRoleForActor(_uid: string, email: string | null, emailVerified: boolean): PlatformRole {
  return emailVerified && email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL ? 'super_admin' : 'cyber_cafe_worker';
}

export function createSessionToken(user: {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  roleId: PlatformRole;
}): string {
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
    name: user.displayName,
    role: user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL ? 'super_admin' : user.roleId,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return encoded + '.' + sign(encoded);
}

function verifySessionToken(token: string): SessionPayload | null {
  const [encoded, supplied, extra] = token.split('.');
  if (!encoded || !supplied || extra) return null;
  const expected = sign(encoded);
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.sub || !payload.email || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    if (payload.emailVerified !== true) return null;
    return payload;
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

export function setSessionCookie(res: Response, token: string): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`);
}

export function clearSessionCookie(res: Response): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

export function authenticateOptional(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const token = readCookie(req, COOKIE_NAME) || bearer;
    const payload = token ? verifySessionToken(token) : null;
    if (payload) {
      req.actor = {
        uid: payload.sub,
        email: payload.email,
        emailVerified: payload.emailVerified,
        displayName: payload.name,
        role: payload.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL ? 'super_admin' : payload.role,
        isGuest: false,
      };
    } else {
      const clientSessionId =
        typeof req.headers['x-hush-session'] === 'string' &&
        /^[a-zA-Z0-9_-]{4,64}$/.test(req.headers['x-hush-session'])
          ? req.headers['x-hush-session']
          : `guest-${crypto.createHash('sha256').update(req.ip || 'local').digest('hex').slice(0, 12)}`;
      req.actor = {
        uid: clientSessionId,
        email: null,
        emailVerified: false,
        displayName: 'Guest Workspace',
        role: 'cyber_cafe_worker',
        isGuest: true,
      };
    }
  } catch {
    req.actor = {
      uid: 'unverified',
      email: null,
      emailVerified: false,
      displayName: null,
      role: 'learner',
      isGuest: true,
    };
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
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
      res.status(403).json({ code: 'forbidden', message: 'Your role does not permit this administrative operation.' });
      return;
    }
    next();
  };
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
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
    const active = (rateBuckets.get(key) || []).filter((time) => now - time < 60_000);
    if (active.length >= maxPerMinute) {
      res.status(429).json({ code: 'rate_limited', message: 'Too many requests. Please try again shortly.' });
      return;
    }
    active.push(now);
    rateBuckets.set(key, active);
    next();
  };
}

export function sanitizePlainText(value: string, maxLength = 2000): string {
  return value.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, maxLength);
}
