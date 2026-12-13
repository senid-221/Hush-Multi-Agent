import { Sandbox } from 'e2b';

export interface CodespaceExecutionFile {
  path: string;
  code: string;
}

export interface CodespaceSandbox {
  files: {
    write(path: string, content: string): Promise<unknown>;
  };
  commands: {
    run(
      command: string,
      options: {
        cwd: string;
        timeoutMs: number;
        envs: Record<string, string>;
        retainOutput: false;
        onStdout: (chunk: string) => void;
        onStderr: (chunk: string) => void;
      }
    ): Promise<{ exitCode?: number }>;
  };
  kill(): Promise<void>;
}

export type CodespaceSandboxFactory = () => Promise<CodespaceSandbox>;

const MAX_FILES = 80;
const MAX_FILE_BYTES = 300_000;
const MAX_TOTAL_BYTES = 1_500_000;
const MAX_OUTPUT_CHARS = 64_000;

function validateWorkspaceFiles(files: CodespaceExecutionFile[]): void {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) {
    throw new Error('The workspace must contain between 1 and 80 files.');
  }

  let totalBytes = 0;
  const seenPaths = new Set<string>();
  for (const file of files) {
    if (!file || typeof file.path !== 'string' || typeof file.code !== 'string') {
      throw new Error('The workspace contains an invalid file.');
    }
    const filePath = file.path;
    if (
      !filePath ||
      filePath.length > 240 ||
      filePath.startsWith('/') ||
      filePath.includes('\\') ||
      filePath.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      throw new Error('The workspace contains an unsafe file path.');
    }
    if (seenPaths.has(filePath)) throw new Error('The workspace contains duplicate file paths.');
    seenPaths.add(filePath);
    const bytes = Buffer.byteLength(file.code, 'utf8');
    if (bytes > MAX_FILE_BYTES) throw new Error('A workspace file exceeds the size limit.');
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error('The workspace exceeds the total size limit.');
  }
}

function appendOutput(current: string, chunk: string): string {
  if (current.length >= MAX_OUTPUT_CHARS) return current;
  return current + chunk.slice(0, MAX_OUTPUT_CHARS - current.length);
}

function shellQuote(value: string): string {
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

export async function executeCodespaceCommand(
  input: {
    files: CodespaceExecutionFile[];
    command: string;
    timeoutMs?: number;
  },
  sandboxFactory: CodespaceSandboxFactory = async () =>
    (await Sandbox.create('base', { timeoutMs: 60_000 })) as unknown as CodespaceSandbox
): Promise<{ stdout: string; stderr: string; exitCode: number; durationMs: number }> {
  validateWorkspaceFiles(input.files);
  if (typeof input.command !== 'string' || !input.command.trim() || input.command.length > 2000) {
    throw new Error('The execution command is invalid.');
  }

  const timeoutMs = Math.max(1_000, Math.min(Number(input.timeoutMs) || 30_000, 30_000));
  const startedAt = Date.now();
  const sandbox = await sandboxFactory();
  let stdout = '';
  let stderr = '';

  try {
    for (const file of input.files) {
      const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
      const targetDirectory = parent ? `/workspace/${parent}` : '/workspace';
      await sandbox.commands.run(`mkdir -p -- ${shellQuote(targetDirectory)}`, {
          cwd: '/',
          timeoutMs: 10_000,
          envs: { CI: '1' },
          retainOutput: false,
          onStdout: (chunk) => { stdout = appendOutput(stdout, chunk); },
          onStderr: (chunk) => { stderr = appendOutput(stderr, chunk); },
      });
      await sandbox.files.write(`/workspace/${file.path}`, file.code);
    }

    try {
      const result = await sandbox.commands.run(input.command.trim(), {
        cwd: '/workspace',
        timeoutMs,
        envs: { CI: '1' },
        retainOutput: false,
        onStdout: (chunk) => { stdout = appendOutput(stdout, chunk); },
        onStderr: (chunk) => { stderr = appendOutput(stderr, chunk); },
      });
      return {
        stdout,
        stderr,
        exitCode: Number.isInteger(result.exitCode) ? Number(result.exitCode) : 0,
        durationMs: Date.now() - startedAt,
      };
    } catch (error) {
      // E2B raises CommandExitError for a non-zero process exit. Preserve the
      // captured output so the terminal can display the actual test/build error.
      if (error && typeof error === 'object' && 'exitCode' in error) {
        const commandError = error as { exitCode?: unknown; stdout?: unknown; stderr?: unknown };
        if (!stdout && typeof commandError.stdout === 'string') stdout = appendOutput(stdout, commandError.stdout);
        if (!stderr && typeof commandError.stderr === 'string') stderr = appendOutput(stderr, commandError.stderr);
        return {
          stdout,
          stderr,
          exitCode: Number.isInteger(commandError.exitCode) ? Number(commandError.exitCode) : 1,
          durationMs: Date.now() - startedAt,
        };
      }
      throw error;
    }
  } finally {
    await sandbox.kill().catch(() => undefined);
  }
}
