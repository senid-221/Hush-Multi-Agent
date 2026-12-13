import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.RUNNER_PORT || 8787);
const TOKEN = process.env.HUSH_RUNNER_TOKEN || '';
const WORK_ROOT = process.env.RUNNER_WORK_ROOT || '/var/lib/hush-runner/jobs';
const MAX_BODY = 2_000_000;
const MAX_FILES = 80;
const MAX_FILE_BYTES = 300_000;
const MAX_TOTAL_BYTES = 1_500_000;
const buckets = new Map();

if (TOKEN.length < 32) throw new Error('HUSH_RUNNER_TOKEN must be at least 32 characters.');
if (process.env.RUNNER_ALLOW_DOCKER !== '1') {
  throw new Error('Set RUNNER_ALLOW_DOCKER=1 only on a dedicated sandbox host.');
}

function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('body_too_large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function validateFiles(files) {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) {
    throw new Error('invalid_files');
  }
  let total = 0;
  const clean = [];
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || typeof file.code !== 'string') {
      throw new Error('invalid_file');
    }
    const rel = file.path;
    if (
      !rel ||
      rel.length > 240 ||
      path.posix.isAbsolute(rel) ||
      path.win32.isAbsolute(rel) ||
      rel.includes('\\') ||
      rel.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      throw new Error('invalid_path');
    }
    const bytes = Buffer.byteLength(file.code, 'utf8');
    total += bytes;
    if (bytes > MAX_FILE_BYTES || total > MAX_TOTAL_BYTES) {
      throw new Error('workspace_too_large');
    }
    clean.push({ path: rel, code: file.code });
  }
  return clean;
}

function runDocker(args, timeoutMs, containerName) {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const cap = 64_000;
    child.stdout.on('data', (chunk) => {
      if (stdout.length < cap) stdout += chunk.toString().slice(0, cap - stdout.length);
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < cap) stderr += chunk.toString().slice(0, cap - stderr.length);
    });
    let timeoutCleanup = Promise.resolve();
    const timer = setTimeout(() => {
      timedOut = true;
      timeoutCleanup = new Promise((done) => {
        const killer = spawn('docker', ['kill', containerName], { stdio: 'ignore' });
        killer.on('error', () => done());
        killer.on('close', () => {
          const remover = spawn('docker', ['rm', '-f', containerName], { stdio: 'ignore' });
          remover.on('error', () => done());
          remover.on('close', () => done());
        });
      });
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', async (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      await timeoutCleanup;
      resolve({
        stdout,
        stderr: timedOut ? stderr + '\nExecution timed out.' : stderr,
        exitCode: timedOut ? 124 : (code ?? 1),
      });
    });
  });
}

async function restoreOwnershipAndRemove(directory) {
  const entries = await fs.readdir(directory);
  for (const name of entries) {
    const target = path.join(directory, name);
    const stat = await fs.lstat(target);
    if (stat.isDirectory()) {
      await restoreOwnershipAndRemove(target);
    } else {
      // lchown avoids following a symlink created by an untrusted command.
      await fs.lchown(target, 0, 0);
    }
  }
  await fs.lchown(directory, 0, 0);
  await fs.rm(directory, { recursive: true, force: true });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    return send(res, 200, { status: 'ok' });
  }
  if (req.method !== 'POST' || req.url !== '/v1/execute') {
    return send(res, 404, { error: 'not_found' });
  }

  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ') || !safeEqual(auth.slice(7), TOKEN)) {
    return send(res, 401, { error: 'unauthorized' });
  }

  const client = req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const active = (buckets.get(client) || []).filter((timestamp) => now - timestamp < 60_000);
  if (active.length >= 5) return send(res, 429, { error: 'rate_limited' });
  active.push(now);
  buckets.set(client, active);

  let jobDir;
  const started = Date.now();
  try {
    const body = await readBody(req);
    if (
      typeof body.workspaceId !== 'string' ||
      typeof body.ownerId !== 'string' ||
      typeof body.command !== 'string' ||
      body.command.length < 1 ||
      body.command.length > 2_000
    ) {
      return send(res, 400, { error: 'invalid_request' });
    }
    const files = validateFiles(body.files);
    const timeoutMs = Math.max(1_000, Math.min(Number(body.timeoutMs) || 30_000, 30_000));
    await fs.mkdir(WORK_ROOT, { recursive: true });
    jobDir = await fs.mkdtemp(path.join(WORK_ROOT, 'job-'));
    await fs.chmod(jobDir, 0o755);
    await fs.chown(jobDir, 10001, 10001);

    for (const file of files) {
      const target = path.join(jobDir, file.path);
      const parent = path.dirname(target);
      await fs.mkdir(parent, { recursive: true, mode: 0o755 });
      // The sandbox runs as UID 10001. Give that unprivileged user ownership
      // of its isolated workspace so package managers and build tools can write.
      await fs.chown(parent, 10001, 10001);
      await fs.writeFile(target, file.code, { flag: 'wx', mode: 0o644 });
      await fs.chown(target, 10001, 10001);
    }

    const id = 'hush-' + crypto.randomBytes(12).toString('hex');
    const result = await runDocker([
      'run', '--name', id, '--rm', '--network', 'none', '--read-only',
      '--memory=512m', '--memory-swap=512m', '--cpus=1', '--pids-limit=128',
      '--cap-drop=ALL', '--security-opt=no-new-privileges', '--user=10001:10001',
      '--tmpfs', '/tmp:rw,noexec,nosuid,size=64m',
      '--mount', `type=bind,src=${jobDir},dst=/workspace,rw`,
      '--workdir', '/workspace', '--env', 'CI=1', 'node:22-alpine',
      'sh', '-lc', body.command,
    ], timeoutMs, id);

    return send(res, 200, { ...result, durationMs: Date.now() - started });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'runner_error';
    const status = message === 'body_too_large' || message === 'workspace_too_large' ? 413 : 400;
    return send(res, status, { error: message });
  } finally {
    if (jobDir) await restoreOwnershipAndRemove(jobDir).catch(() => {});
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`HUSH sandbox runner listening on ${PORT}`);
});
