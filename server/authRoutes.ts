import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'node:crypto';
import { Sandbox } from 'e2b';
import { prisma } from './prisma.ts';
import { executeCodespaceCommand } from './codespaceRunner.ts';
import {
  clearSessionCookie,
  createRateLimiter,
  createSessionToken,
  requireAuth,
  setSessionCookie,
  type AuthenticatedRequest,
} from './authMiddleware.ts';

const router = Router();
const STATE_COOKIE = 'hush_oauth_state';

function oauthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('Google OAuth is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI.');
  }
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

function cookieValue(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

function profileDto(user: {
  id: string; email: string; emailVerified: boolean; displayName: string;
  avatarUrl: string | null; roleId: string; accountStatus: string;
  preferredLanguage: string; skillLevel: string; cyberCafeName: string | null;
  district: string | null; phone: string | null;
}) {
  return {
    uid: user.id, email: user.email, emailVerified: user.emailVerified,
    displayName: user.displayName, photoURL: user.avatarUrl, roleId: user.roleId,
    accountStatus: user.accountStatus, preferredLanguage: user.preferredLanguage,
    skillLevel: user.skillLevel, cyberCafeName: user.cyberCafeName,
    district: user.district, phone: user.phone,
  };
}

router.get('/google', (_req, res) => {
  try {
    const state = crypto.randomBytes(32).toString('base64url');
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${STATE_COOKIE}=${state}; Path=/api/auth/google/callback; HttpOnly; SameSite=Lax; Max-Age=600${secure}`);
    const url = oauthClient().generateAuthUrl({
      access_type: 'online',
      prompt: 'select_account',
      response_type: 'code',
      scope: ['openid', 'email', 'profile'],
      state,
    });
    res.redirect(url);
  } catch (error) {
    res.status(503).json({ code: 'oauth_not_configured', message: error instanceof Error ? error.message : 'Google OAuth unavailable.' });
  }
});

router.get('/google/callback', async (req, res) => {
  const stateCookie = cookieValue(req.headers.cookie, STATE_COOKIE);
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${STATE_COOKIE}=; Path=/api/auth/google/callback; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  if (!stateCookie || !state || stateCookie.length !== state.length || !crypto.timingSafeEqual(Buffer.from(stateCookie), Buffer.from(state)) || !code) {
    res.status(400).send('Google sign-in could not be verified. Please try again.');
    return;
  }
  try {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) throw new Error('Google did not return an ID token.');
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new Error('A verified Google email address is required.');
    }
    const email = payload.email.toLowerCase();
    const bootstrapAdminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const isBootstrapAdmin = Boolean(bootstrapAdminEmail && email === bootstrapAdminEmail);
    const user = await prisma.user.upsert({
      where: { googleId: payload.sub },
      create: {
        googleId: payload.sub,
        email,
        emailVerified: true,
        displayName: (payload.name || email).slice(0, 120),
        avatarUrl: payload.picture || null,
        roleId: isBootstrapAdmin ? 'super_admin' : 'cyber_cafe_worker',
      },
      update: {
        email,
        emailVerified: true,
        displayName: (payload.name || email).slice(0, 120),
        avatarUrl: payload.picture || null,
        roleId: isBootstrapAdmin ? 'super_admin' : undefined,
      },
    });
    setSessionCookie(res, createSessionToken(user));
    res.redirect(process.env.APP_URL || '/');
  } catch (error) {
    console.error('Google OAuth callback failed:', error);
    res.status(401).send('Google sign-in failed. Check OAuth configuration and try again.');
  }
});

router.get('/me', (req: AuthenticatedRequest, res) => {
  if (!req.actor || req.actor.isGuest) {
    res.json({ actor: { uid: 'guest', email: null, emailVerified: false, displayName: 'Guest Workspace', role: 'cyber_cafe_worker', isGuest: true }, user: null });
    return;
  }
  res.json({ actor: req.actor });
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

router.get('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.actor!.uid } });
  if (!user) { res.status(404).json({ code: 'user_not_found' }); return; }
  res.json({ profile: profileDto(user) });
});

router.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body as Record<string, unknown>;
  const allowed = ['displayName', 'preferredLanguage', 'skillLevel', 'cyberCafeName', 'district', 'phone'];
  const patch: Record<string, unknown> = {};
  for (const key of allowed) {
    if (body[key] === undefined) continue;
    if (body[key] !== null && typeof body[key] !== 'string') {
      res.status(400).json({ code: 'invalid_profile_field', field: key }); return;
    }
    const value = typeof body[key] === 'string' ? body[key].trim() : null;
    const limits: Record<string, number> = { displayName: 120, preferredLanguage: 2, skillLevel: 20, cyberCafeName: 120, district: 80, phone: 32 };
    if (value && value.length > limits[key]) { res.status(400).json({ code: 'profile_field_too_long', field: key }); return; }
    patch[key] = value;
  }
  if (patch.displayName !== undefined && !patch.displayName) patch.displayName = 'HUSH Worker';
  const user = await prisma.user.update({ where: { id: req.actor!.uid }, data: patch as Prisma.UserUpdateInput });
  res.json({ profile: profileDto(user) });
});

router.post('/conversations/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { chat, serviceRole, deliveryMode, message } = req.body || {};
  if (!chat?.id || !message?.id || !['user', 'assistant'].includes(message.role) || typeof message.text !== 'string') {
    res.status(400).json({ code: 'invalid_conversation_payload' }); return;
  }
  const id = String(chat.id).slice(0, 120);
  const existingConversation = await prisma.conversation.findUnique({ where: { id }, select: { userId: true } });
  if (existingConversation && existingConversation.userId !== req.actor!.uid) { res.status(403).json({ code: 'forbidden' }); return; }
  await prisma.conversation.upsert({
    where: { id },
    create: { id, userId: req.actor!.uid, title: String(chat.title || 'New chat').slice(0, 140), serviceRole: String(serviceRole || 'auto').slice(0, 40), deliveryMode: String(deliveryMode || 'direct').slice(0, 32) },
    update: { title: String(chat.title || 'New chat').slice(0, 140), serviceRole: String(serviceRole || 'auto').slice(0, 40), deliveryMode: String(deliveryMode || 'direct').slice(0, 32) },
  });
  const conversation = await prisma.conversation.findUnique({ where: { id }, select: { userId: true } });
  if (conversation?.userId !== req.actor!.uid) { res.status(403).json({ code: 'forbidden' }); return; }
  const messageId = String(message.id).slice(0, 120);
  const existingMessage = await prisma.chatMessage.findUnique({ where: { id: messageId }, select: { userId: true } });
  if (existingMessage && existingMessage.userId !== req.actor!.uid) { res.status(403).json({ code: 'forbidden' }); return; }
  await prisma.chatMessage.upsert({
    where: { id: messageId },
    create: { id: String(message.id).slice(0, 120), conversationId: id, userId: req.actor!.uid, role: message.role, text: message.text.slice(0, 32000), reasoning: typeof message.reasoning === 'string' ? message.reasoning.slice(0, 2000) : null, isError: typeof message.isError === 'boolean' ? message.isError : null },
    update: { text: message.text.slice(0, 32000), reasoning: typeof message.reasoning === 'string' ? message.reasoning.slice(0, 2000) : null, isError: typeof message.isError === 'boolean' ? message.isError : null },
  });
  res.json({ ok: true });
});

router.post('/assessments', requireAuth, async (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  if (typeof b.quizId !== 'string' || typeof b.courseId !== 'string' || !Number.isFinite(b.score)) { res.status(400).json({ code: 'invalid_assessment' }); return; }
  const score = Math.max(0, Math.min(100, Math.round(Number(b.score))));
  const assessment = await prisma.assessment.create({ data: { userId: req.actor!.uid, quizId: b.quizId.slice(0, 64), courseId: b.courseId.slice(0, 64), score, passed: Boolean(b.passed) } });
  let certificate = null;
  if (b.certificate && typeof b.certificate.certificateCode === 'string') {
    const certificateCode = b.certificate.certificateCode.slice(0, 48);
    const existingCertificate = await prisma.certificate.findUnique({ where: { certificateCode }, select: { userId: true } });
    if (existingCertificate && existingCertificate.userId !== req.actor!.uid) { res.status(409).json({ code: 'certificate_code_conflict' }); return; }
    certificate = await prisma.certificate.upsert({
      where: { certificateCode },
      create: { id: b.certificate.certificateCode.slice(0, 48), userId: req.actor!.uid, courseId: String(b.certificate.courseId || b.courseId).slice(0, 64), courseTitle: String(b.certificate.courseTitle || '').slice(0, 160), recipientName: String(b.certificate.recipientName || '').slice(0, 120), certificateCode: b.certificate.certificateCode.slice(0, 48), score },
      update: {},
    });
  }
  res.json({ assessment, certificate });
});

router.post('/practice-evaluations', requireAuth, async (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  if (typeof b.scenarioId !== 'string' || !b.evaluation || typeof b.evaluation.feedback !== 'string') { res.status(400).json({ code: 'invalid_practice_evaluation' }); return; }
  const sessionId = `prac-${crypto.randomUUID()}`;
  const session = await prisma.practiceSession.create({ data: { id: sessionId, userId: req.actor!.uid, scenarioId: b.scenarioId.slice(0, 64), scenarioTitle: String(b.scenarioTitle || '').slice(0, 160), skillId: String(b.skillId || '').slice(0, 64), status: 'completed', turnCount: Math.max(0, Math.min(100, Number(b.turnCount) || 0)) } });
  const e = b.evaluation;
  const evaluation = await prisma.practiceEvaluation.create({ data: { id: `eval-${crypto.randomUUID()}`, userId: req.actor!.uid, sessionId, overallScore: Math.round(Number(e.overallScore) || 0), accuracyScore: Math.round(Number(e.accuracyScore) || 0), procedureScore: Math.round(Number(e.procedureScore) || 0), communicationScore: Math.round(Number(e.communicationScore) || 0), privacyScore: Math.round(Number(e.privacyScore) || 0), feedback: e.feedback.slice(0, 2000) } });
  res.json({ session, evaluation });
});

router.get('/codespace/workspaces/latest', requireAuth, async (req: AuthenticatedRequest, res) => {
  const workspace = await prisma.codeWorkspace.findFirst({
    where: { userId: req.actor!.uid },
    orderBy: { updatedAt: 'desc' },
  });
  res.json({ workspace });
});

router.post('/codespace/workspaces', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body || {};
  const id = typeof body.id === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(body.id)
    ? body.id
    : `workspace-${crypto.randomUUID()}`;
  if (typeof body.title !== 'string' || !Array.isArray(body.files) || body.files.length < 1 || body.files.length > 80) {
    res.status(400).json({ code: 'invalid_workspace_payload' }); return;
  }
  const title = body.title.trim().slice(0, 140) || 'Untitled workspace';
  const kind = ['website', 'system', 'code'].includes(body.kind) ? body.kind : 'code';
  const files: Array<{ id: string; path: string; language: string; code: string }> = [];
  let totalBytes = 0;
  for (const item of body.files) {
    if (!item || typeof item.path !== 'string' || typeof item.language !== 'string' || typeof item.code !== 'string') {
      res.status(400).json({ code: 'invalid_workspace_file' }); return;
    }
    const filePath = item.path.trim();
    if (!filePath || filePath.length > 240 || filePath.startsWith('/') || filePath.includes(String.fromCharCode(92)) || filePath.split('/').some((part: string) => !part || part === '.' || part === '..')) {
      res.status(400).json({ code: 'invalid_workspace_path' }); return;
    }
    const code = item.code;
    totalBytes += Buffer.byteLength(code, 'utf8');
    if (code.length > 300_000 || totalBytes > 1_500_000) {
      res.status(413).json({ code: 'workspace_too_large' }); return;
    }
    files.push({
      id: typeof item.id === 'string' ? item.id.slice(0, 120) : `file-${files.length + 1}`,
      path: filePath,
      language: item.language.slice(0, 32),
      code,
    });
  }
  const existing = await prisma.codeWorkspace.findUnique({ where: { id }, select: { userId: true } });
  if (existing && existing.userId !== req.actor!.uid) { res.status(403).json({ code: 'forbidden' }); return; }
  const workspace = await prisma.codeWorkspace.upsert({
    where: { id },
    create: { id, userId: req.actor!.uid, title, kind, files: files as Prisma.InputJsonValue },
    update: { title, kind, files: files as Prisma.InputJsonValue },
  });
  res.json({ workspace });
});

router.post('/codespace/execute', requireAuth, createRateLimiter(5), async (req: AuthenticatedRequest, res) => {
  if (!process.env.E2B_API_KEY) {
    res.status(503).json({ code: 'e2b_not_configured', message: 'E2B sandbox execution is not configured yet. Add E2B_API_KEY to the server environment.' });
    return;
  }
  const { workspaceId, command } = req.body || {};
  if (typeof workspaceId !== 'string' || !/^workspace-[a-zA-Z0-9_-]{6,100}$/.test(workspaceId) || typeof command !== 'string' || !command.trim() || command.length > 2000) {
    res.status(400).json({ code: 'invalid_execution_request' });
    return;
  }
  const workspace = await prisma.codeWorkspace.findFirst({ where: { id: workspaceId, userId: req.actor!.uid } });
  if (!workspace) { res.status(404).json({ code: 'workspace_not_found' }); return; }
  try {
    const result = await executeCodespaceCommand({
      files: workspace.files as Array<{ path: string; code: string }>,
      command: command.trim(),
      timeoutMs: 30_000,
    });
    res.json(result);
  } catch (error) {
    const timedOut = error instanceof Error && /timeout|deadline/i.test(`${error.name} ${error.message}`);
    console.error('Codespace E2B execution failed:', error instanceof Error ? error.message : 'unknown_error');
    res.status(timedOut ? 504 : 502).json({
      code: timedOut ? 'e2b_execution_timeout' : 'e2b_sandbox_unavailable',
      message: timedOut ? 'The sandbox command exceeded its time limit.' : 'E2B could not start or complete this sandbox command.',
    });
  }
});


router.post('/codespace/preview/start', requireAuth, createRateLimiter(3), async (req: AuthenticatedRequest, res) => {
  if (!process.env.E2B_API_KEY) {
    res.status(503).json({ code: 'e2b_not_configured', message: 'E2B live preview is not configured. Add E2B_API_KEY to the server environment.' });
    return;
  }

  const { workspaceId } = req.body || {};
  if (typeof workspaceId !== 'string' || !/^workspace-[a-zA-Z0-9_-]{6,100}$/.test(workspaceId)) {
    res.status(400).json({ code: 'invalid_workspace_id' });
    return;
  }

  const workspace = await prisma.codeWorkspace.findFirst({
    where: { id: workspaceId, userId: req.actor!.uid },
  });
  if (!workspace) { res.status(404).json({ code: 'workspace_not_found' }); return; }

  const files = workspace.files as Array<{ path: string; code: string }>;
  const allowedExtensions = new Set(['.html', '.htm', '.css', '.js', '.mjs', '.json', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf']);
  const previewFiles = files.filter((file) => {
    const parts = file.path.split('/');
    const name = parts[parts.length - 1] || '';
    const dot = name.lastIndexOf('.');
    const extension = dot >= 0 ? name.slice(dot).toLowerCase() : '';
    return !parts.some((part) => part.startsWith('.')) && allowedExtensions.has(extension);
  });
  if (!previewFiles.some((file) => file.path === 'index.html')) {
    res.status(400).json({ code: 'preview_index_missing', message: 'Add an index.html file to this workspace before starting a web preview.' });
    return;
  }

  let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | null = null;
  let stage = 'sandbox_create';
  let transferStep = 'not_started';
  // E2B's base template runs commands as an unprivileged user. Keep preview
  // files under /tmp rather than trying to create a directory at filesystem root.
  const previewRoot = '/tmp/hush-workspace-preview';
  try {
    if (workspace.e2bSandboxId) {
      try {
        const previous = await Sandbox.connect(workspace.e2bSandboxId, { timeoutMs: 10_000 });
        await previous.kill();
      } catch {
        // The previous preview may already have expired or been removed.
      }
    }

    sandbox = await Sandbox.create('base', {
      timeoutMs: 60 * 60 * 1000,
      lifecycle: { onTimeout: 'pause', autoResume: true },
      network: { allowPublicTraffic: true },
      metadata: { app: 'hush-codespace-preview', workspaceId },
    });

    stage = 'file_transfer';
    transferStep = 'create_preview_directory';
    await sandbox.commands.run(`mkdir -p ${previewRoot}`, { cwd: '/tmp', timeoutMs: 10_000 });
    for (const file of previewFiles) {
      const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
      if (parent) {
        transferStep = `create_parent_directory:${parent}`;
        const safeParent = parent.split('/').map((part) => "'" + part.replace(/'/g, "'\\''") + "'").join('/');
        await sandbox.commands.run(`mkdir -p ${previewRoot}/${safeParent}`, { cwd: '/tmp', timeoutMs: 10_000 });
      }
      transferStep = `write_file:${file.path}`;
      await sandbox.files.write(`${previewRoot}/${file.path}`, file.code);
    }

    stage = 'server_start';
    const processHandle = await sandbox.commands.run(
      `python3 -m http.server 4173 --bind 0.0.0.0 --directory ${previewRoot}`,
      { cwd: '/', background: true, timeoutMs: 0 },
    );
    await processHandle.disconnect();

    stage = 'server_health_check';
    const url = `https://${sandbox.getHost(4173)}`;
    let ready = false;
    for (let attempt = 0; attempt < 15; attempt += 1) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (response.ok) { ready = true; break; }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    if (!ready) throw new Error('E2B preview server did not become ready.');

    stage = 'save_preview_session';
    const previewExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await prisma.codeWorkspace.update({
      where: { id: workspace.id },
      data: { e2bSandboxId: sandbox.sandboxId, previewUrl: url, previewExpiresAt },
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ url, expiresInSeconds: 3600, sandboxId: sandbox.sandboxId });
  } catch (error) {
    if (sandbox) await sandbox.kill().catch(() => undefined);
    const errorRecord = error && typeof error === 'object' ? error as { name?: unknown; code?: unknown; status?: unknown } : {};
    const errorDetails = error && typeof error === 'object'
      ? error as { message?: unknown; stderr?: unknown; stdout?: unknown; error?: unknown }
      : {};
    const rawErrorMessage = error instanceof Error ? error.message : 'Unknown provider error';
    const rawCommandDetail = [errorDetails.stderr, errorDetails.error, errorDetails.stdout]
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      .join(' | ');
    const diagnosticMessage = [rawErrorMessage, rawCommandDetail].filter(Boolean).join(' — ');
    const safeErrorMessage = diagnosticMessage
      .replace(/(api[_-]?key|token|secret|authorization)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
      .replace(/Bearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
      .replace(/[\r\n\t]+/g, ' ')
      .slice(0, 240);
    const timedOut = error instanceof Error && /timeout|deadline/i.test(`${error.name} ${error.message}`);
    const stageMessages: Record<string, string> = {
      sandbox_create: 'E2B could not create a sandbox. Check the API key, E2B project quota, and template access.',
      file_transfer: 'The E2B sandbox started, but project files could not be copied.',
      server_start: 'Project files were copied, but the preview web server could not start.',
      server_health_check: 'The preview server started but did not respond. Check that index.html and its assets are valid.',
      save_preview_session: 'The preview started, but HUSH could not save its session. Check the database migration.',
    };
    const diagnosticCode = timedOut ? 'e2b_preview_timeout' : `e2b_preview_${stage}_failed`;
    console.error('Codespace E2B preview failed', {
      stage,
      name: typeof errorRecord.name === 'string' ? errorRecord.name : 'UnknownError',
      code: typeof errorRecord.code === 'string' || typeof errorRecord.code === 'number' ? errorRecord.code : undefined,
      status: typeof errorRecord.status === 'number' ? errorRecord.status : undefined,
      providerMessage: safeErrorMessage,
      ...(stage === 'file_transfer' ? { transferStep } : {}),
    });
    res.status(timedOut ? 504 : stage === 'save_preview_session' ? 500 : 502).json({
      code: timedOut ? 'e2b_preview_timeout' : diagnosticCode,
      stage,
      message: timedOut ? 'E2B preview startup timed out. Please retry.' : stageMessages[stage],
      detail: safeErrorMessage,
    });
  }
});

router.post('/codespace/preview/stop', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { workspaceId } = req.body || {};
  if (typeof workspaceId !== 'string') { res.status(400).json({ code: 'invalid_workspace_id' }); return; }
  const workspace = await prisma.codeWorkspace.findFirst({
    where: { id: workspaceId, userId: req.actor!.uid },
  });
  if (!workspace) { res.status(404).json({ code: 'workspace_not_found' }); return; }
  if (workspace.e2bSandboxId) {
    try {
      const sandbox = await Sandbox.connect(workspace.e2bSandboxId, { timeoutMs: 10_000 });
      await sandbox.kill();
    } catch {
      // Stopping an already-expired preview is idempotent.
    }
  }
  await prisma.codeWorkspace.update({
    where: { id: workspace.id },
    data: { e2bSandboxId: null, previewUrl: null, previewExpiresAt: null },
  });
  res.json({ stopped: true });
});

router.post('/file-assets', requireAuth, async (req: AuthenticatedRequest, res) => {
  const b = req.body || {};
  if (typeof b.fileName !== 'string' || typeof b.mimeType !== 'string' || typeof b.purpose !== 'string') { res.status(400).json({ code: 'invalid_file_asset' }); return; }
  const file = await prisma.fileAsset.create({ data: { id: `file-${crypto.randomUUID()}`, userId: req.actor!.uid, fileName: b.fileName.slice(0, 180), mimeType: b.mimeType.slice(0, 120), sizeBytes: Math.max(0, Math.min(10485760, Math.round(Number(b.sizeBytes) || 0))), purpose: b.purpose.slice(0, 32) } });
  res.json({ file });
});

router.get('/workspace-records', requireAuth, async (req: AuthenticatedRequest, res) => {
  const [certificates, practiceEvaluations] = await Promise.all([
    prisma.certificate.findMany({ where: { userId: req.actor!.uid }, orderBy: { issuedAt: 'desc' }, take: 20 }),
    prisma.practiceEvaluation.findMany({ where: { userId: req.actor!.uid }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ]);
  res.json({ certificates, practiceEvaluations });
});

export default router;
