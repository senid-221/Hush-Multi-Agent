import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeCodespaceCommand,
  type CodespaceSandbox,
} from './codespaceRunner';

function fakeSandbox(overrides: Partial<CodespaceSandbox> = {}) {
  const writes: Array<{ path: string; code: string }> = [];
  const commands: string[] = [];
  let killed = false;
  const sandbox: CodespaceSandbox = {
    files: {
      write: async (path, code) => { writes.push({ path, code }); },
    },
    commands: {
      run: async (command, options) => {
        commands.push(command);
        if (!command.startsWith('mkdir -p -- ')) {
          options.onStdout('test output');
        }
        return { exitCode: 0 };
      },
    },
    kill: async () => { killed = true; },
    ...overrides,
  };
  return { sandbox, writes, commands, wasKilled: () => killed };
}

test('executes a workspace in an isolated sandbox and always destroys it', async () => {
  const fake = fakeSandbox();
  const result = await executeCodespaceCommand(
    { files: [{ path: 'index.html', code: '<h1>HUSH</h1>' }], command: 'npm test' },
    async () => fake.sandbox,
  );

  assert.equal(fake.writes[0]?.path, '/workspace/index.html');
  assert.equal(result.stdout, 'test output');
  assert.equal(result.exitCode, 0);
  assert.equal(fake.commands.at(-1), 'npm test');
  assert.equal(fake.wasKilled(), true);
});

test('creates nested workspace directories before transferring files', async () => {
  const fake = fakeSandbox();
  await executeCodespaceCommand(
    { files: [{ path: "src/components/O'Hush.tsx", code: 'export {};' }], command: 'npm test' },
    async () => fake.sandbox,
  );

  assert.equal(fake.commands[0], "mkdir -p -- '/workspace/src/components'");
  assert.equal(fake.writes[0]?.path, "/workspace/src/components/O'Hush.tsx");
  assert.equal(fake.wasKilled(), true);
});

test('rejects duplicate file paths before creating a sandbox', async () => {
  let factoryCalled = false;
  await assert.rejects(
    executeCodespaceCommand(
      { files: [{ path: 'src/index.ts', code: 'a' }, { path: 'src/index.ts', code: 'b' }], command: 'echo test' },
      async () => {
        factoryCalled = true;
        return fakeSandbox().sandbox;
      },
    ),
    /duplicate file paths/,
  );
  assert.equal(factoryCalled, false);
});

test('rejects path traversal before creating a sandbox', async () => {
  let factoryCalled = false;
  await assert.rejects(
    executeCodespaceCommand(
      { files: [{ path: '../secrets.txt', code: 'nope' }], command: 'echo test' },
      async () => {
        factoryCalled = true;
        return fakeSandbox().sandbox;
      },
    ),
    /unsafe file path/,
  );
  assert.equal(factoryCalled, false);
});

test('returns non-zero command output instead of hiding the test failure', async () => {
  const fake = fakeSandbox({
    commands: {
      run: async (command, options) => {
        if (command.startsWith('mkdir -p -- ')) {
          return { exitCode: 0 };
        }
        options.onStderr('test failed');
        throw Object.assign(new Error('Command exited with code 2'), {
          exitCode: 2,
          stderr: 'test failed',
        });
      },
    },
  });
  const result = await executeCodespaceCommand(
    { files: [{ path: 'index.html', code: '<h1>HUSH</h1>' }], command: 'npm test' },
    async () => fake.sandbox,
  );
  assert.equal(result.stderr, 'test failed');
  assert.equal(result.exitCode, 2);
  assert.equal(fake.wasKilled(), true);
});
