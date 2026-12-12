import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from './db.ts';

const router = Router();

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index >= 0 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return undefined; }
    }
  }
  return undefined;
}
const SESSION_COOKIE = 'hush_session';
const STATE_COOKIE = 'hush_oauth_state';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const BOOTSTRAP_ADMIN_EMAIL = 'iremeairwanda@gmail.com';

function oauthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_CALLBACK_URL ||
    `${process.env.APP_URL || 'http://localhost:3000'}/api/auth/google/callback`;
  if (!clientId || ! clientSecret) {
    throw new Error('Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

router.get('/google', (req: Request, res: Response) => {
  try {
    const state = crypto.randomBytes(32).toString('base64url');
    res.cookie(STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));
    const url = oauthClient().generateAuthUrl({
      access_type: 'online',
      prompt: 'select_account',
      scope: ['openid', 'email', 'profile'],
      state,
    });
    res.redirect(url);
  } catch (error) {
    res.status(503).json({
      code: 'oauth_not_configured',
      message: error instanceof Error ? error.message : 'Google sign-in is unavailable.',
    });
  }
});

router.get('/google/callback', async (req: Request, res: Response) => {
  const stateCookie = readCookie(req, STATE_COOKIE);
  const stateQuery = typeof req.query.state === 'string' ? req.query.state : '';
  res.clearCookie(STATE_COOKIE, cookieOptions(0));

  if (!stateCookie || !stateQuery || stateCookie.length !== stateQuery.length ||
      !crypto.timingSafeEqual(Buffer.from(stateCookie), Buffer.from(stateQuery))) {
    res.status(400).send('Google sign-in could not be verified. Please try again.');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) {
    res.status(400).send('Google did not return an authorization code.');
    return;
  }

  try {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) throw new Error('Google did not return an ID token.');
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const profile = ticket.getPayload();
    if (!profile?.sub || !profile.email || !profile.email_verified) {
      res.status(403).send('A verified Google email account is required.');
      return;
    }

    const email = profile.email.toLowerCase();
    const user = await prisma.user.upsert({
      where: { googleSubject: profile.sub },
      create: {
        googleSubject: profile.sub,
        email,
        emailVerified: true,
        displayName: profile.name || email,
        avatarUrl: profile.picture || null,
        role: email === BOOTSTRAP_ADMIN_EMAIL ? 'SUPER_ADMIN' : 'CYBER_CAFE_WORKER',
        accounts: {
          create: { provider: 'google', providerAccountId: profile.sub },
        },
      },
      update: {
        email,
        emailVerified: true,
        displayName: profile.name || email,
        avatarUrl: profile.picture || null,
      },
      select: { id: true, status: true },
    });

    if (user.status !== 'ACTIVE') {
      res.status(403).send('This HUSH account is not active. Contact an administrator.');
      return;
    }

    const rawSession = crypto.randomBytes(32).toString('base64url');
    await prisma.session.create({
      data: {
        tokenHash: hashToken(rawSession),
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    });
    res.cookie(SESSION_COOKIE, rawSession, cookieOptions(SESSION_TTL_MS));
    res.redirect('/');
  } catch (error) {
    console.error('[auth/google/callback]', error);
    res.status(500).send('Google sign-in failed. Please try again.');
  }
});

router.post('/logout', async (req: Request, res: Response) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } }).catch(() => undefined);
  }
  res.clearCookie(SESSION_COOKIE, cookieOptions(0));
  res.status(204).end();
});

export { router as googleAuthRouter };
export { SESSION_COOKIE, hashToken };
