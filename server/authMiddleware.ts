import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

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

const BOOTSTRAP_ADMIN_EMAIL = 'iremeairwanda@gmail.com';

function loadFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
    };
    if (
      !raw.projectId ||
      raw.projectId === 'remixed-project-id' ||
      raw.projectId.trim() === ''
    ) {
      return null;
    }
    return raw.projectId.trim();
  } catch {
    return null;
  }
}

let firebaseAdminInitialized = false;
function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;
  if (!firebaseAdminInitialized) {
    const app = getApps().length ? getApp() : initializeApp({ projectId });
    firebaseAdminInitialized = true;
    return getAuth(app);
  }
  return getAuth(getApp());
}

const roleOverrides = new Map<string, PlatformRole>();

export function setInMemoryRoleOverride(uid: string, role: PlatformRole) {
  roleOverrides.set(uid, role);
}

export function resolveRoleForActor(
  uid: string,
  email: string | null,
  emailVerified: boolean
): PlatformRole {
  if (
    emailVerified &&
    email &&
    email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  ) {
    return 'super_admin';
  }
  return roleOverrides.get(uid) ?? 'cyber_cafe_worker';
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 ? token : null;
}

export async function authenticateOptional(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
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
    next();
    return;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    next();
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = typeof decoded.email === 'string' ? decoded.email : null;
    const emailVerified = Boolean(decoded.email_verified);
    req.actor = {
      uid: decoded.uid,
      email,
      emailVerified,
      displayName:
        typeof decoded.name === 'string' ? decoded.name : email || 'HUSH User',
      role: resolveRoleForActor(decoded.uid, email, emailVerified),
      isGuest: false,
    };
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
      res.status(401).json({
        code: 'unauthorized',
        message: 'Verified sign-in is required.',
      });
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

// --- Security Headers & Rate Limiter ---

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), camera=(), payment=()'
  );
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
