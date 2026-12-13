import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODESPACE_PATH,
  buildWorkspaceAgentContext,
  buildWorkspaceAgentPrompt,
  extractWorkspaceProject,
  findLatestWorkspaceInChat,
  isCodespaceRoute,
  shouldAutoOpenCodespace,
} from './codespace';

test('isCodespaceRoute recognizes /codespace and subpaths cleanly', () => {
  assert.equal(isCodespaceRoute('/codespace'), true);
  assert.equal(isCodespaceRoute(`${CODESPACE_PATH}/preview`), true);
  assert.equal(isCodespaceRoute('/'), false);
  assert.equal(isCodespaceRoute('/studio'), false);
});

test('extractWorkspaceProject extracts multi-file files and live preview bundle', () => {
  const markdown = [
    'Here is your Kigali Clinic Portal:',
    '',
    'File: `index.html`',
    '```html',
    '<!DOCTYPE html>',
    '<html><head><title>Kigali Clinic Portal</title></head>',
    '<body><header><h1>Kigali Clinic</h1></header><main><button id="go">Check In</button></main></body></html>',
    '```',
    '',
    '```css',
    'body { font-family: system-ui; background: #fff; }',
    '```',
    '',
    '```python',
    '# api/main.py',
    'from fastapi import FastAPI',
    'app = FastAPI()',
    '@app.get("/health")',
    'def health():',
    '    return {"ok": True}',
    '```',
  ].join('\n');

  const project = extractWorkspaceProject({
    messageId: 'msg-1',
    text: markdown,
    isStreaming: false,
  });

  assert.ok(project);
  assert.equal(project.title, 'Kigali Clinic Portal');
  assert.equal(project.kind, 'system');
  assert.equal(project.files.length, 3);
  assert.equal(project.files[0].path, 'index.html');
  assert.equal(project.files[1].path, 'styles.css');
  assert.equal(project.files[2].path, 'api/main.py');
  assert.ok(project.previewBundle);
});

test('shouldAutoOpenCodespace opens for coding/web/system builds and skips casual chat or short shell snippets', () => {
  assert.equal(
    shouldAutoOpenCodespace({
      text: '```html\n<!DOCTYPE html><html><head><title>Shop</title></head><body><h1>Shop</h1></body></html>\n```',
      serviceRole: 'coding-agent',
      promptText: 'Build a modern responsive shop website',
      isStreaming: false,
    }),
    true
  );

  assert.equal(
    shouldAutoOpenCodespace({
      text: 'Muraho! Uraho neza? Ndashobora kugufasha muri byinshi.',
      serviceRole: 'coding-agent',
      promptText: 'Muraho',
      isStreaming: false,
    }),
    false
  );

  assert.equal(
    shouldAutoOpenCodespace({
      text: 'Run this command to check your IP:\n```bash\nipconfig /all\n```',
      serviceRole: 'tech-solver',
      promptText: 'How do I check my Windows IP address?',
      isStreaming: false,
    }),
    false
  );

  assert.equal(
    shouldAutoOpenCodespace({
      text: '```python\nfrom fastapi import FastAPI\napp = FastAPI()\n@app.get("/")\ndef root():\n    return {"status": "ok"}\n```',
      serviceRole: 'coding-agent',
      promptText: 'Write a FastAPI service in Python',
      isStreaming: false,
    }),
    true
  );
});

test('findLatestWorkspaceInChat selects latest or preferred assistant workspace', () => {
  const chat = {
    id: 'chat-1',
    title: 'Hospital App',
    card: null,
    updatedAt: 1000,
    messages: [
      { id: 'u1', role: 'user' as const, text: 'Build hospital app v1' },
      {
        id: 'a1',
        role: 'assistant' as const,
        text: '```html\n<!DOCTYPE html><html><head><title>HMS v1</title></head><body><main>V1</main></body></html>\n```',
      },
      { id: 'u2', role: 'user' as const, text: 'Update to v2' },
      {
        id: 'a2',
        role: 'assistant' as const,
        text: '```html\n<!DOCTYPE html><html><head><title>HMS v2</title></head><body><main>V2</main></body></html>\n```',
      },
    ],
  };

  const latest = findLatestWorkspaceInChat(chat);
  assert.equal(latest?.messageId, 'a2');
  assert.equal(latest?.title, 'HMS v2');

  const first = findLatestWorkspaceInChat(chat, { preferredMessageId: 'a1' });
  assert.equal(first?.messageId, 'a1');
  assert.equal(first?.title, 'HMS v1');
});


test('buildWorkspaceAgentContext includes complete relevant files and project inventory', () => {
  const context = buildWorkspaceAgentContext([
    { path: 'src/payments.ts', language: 'ts', code: 'export function calculateInvoice() { return 42; }' },
    { path: 'README.md', language: 'markdown', code: '# Project\nArchitecture and setup notes.' },
    { path: 'src/unrelated.ts', language: 'ts', code: 'export const unrelated = true;' },
  ], 'Fix the payments invoice calculation.');

  assert.equal(context.totalFiles, 3);
  assert.equal(context.omittedFiles.length, 0);
  assert.ok(context.text.includes('PROJECT FILE TREE'));
  assert.ok(context.text.includes('===== FILE: src/payments.ts ====='));
  assert.ok(context.text.includes('export function calculateInvoice() { return 42; }'));
  assert.ok(context.text.includes('===== FILE: README.md ====='));
});

test('buildWorkspaceAgentContext never truncates a file and clearly lists omitted paths', () => {
  const largeCode = 'x'.repeat(9_000);
  const context = buildWorkspaceAgentContext([
    { path: 'src/large.ts', language: 'ts', code: largeCode },
    { path: 'src/payments.ts', language: 'ts', code: 'export const invoiceTotal = 42;' },
  ], 'Update payments.', 8_000);

  assert.ok(context.includedFiles.includes('src/payments.ts'));
  assert.ok(context.omittedFiles.includes('src/large.ts'));
  assert.ok(!context.text.includes(largeCode));
  assert.ok(context.text.includes('Do not claim to have inspected or changed an omitted file.'));
  assert.ok(context.text.includes('- src/large.ts'));
});


test('buildWorkspaceAgentPrompt applies staged agent workflow and safety boundaries', () => {
  const result = buildWorkspaceAgentPrompt([
    { path: 'package.json', language: 'json', code: '{"scripts":{"test":"vitest run"}}' },
    { path: 'src/App.tsx', language: 'tsx', code: 'export default function App(){ return <main />; }' },
  ], 'Add a responsive dashboard.');

  assert.ok(result.prompt.includes('understand the requested outcome'));
  assert.ok(result.prompt.includes('implementation plan'));
  assert.ok(result.prompt.includes('review the resulting code'));
  assert.ok(result.prompt.includes('Never print, request, copy, or modify secret values.'));
  assert.ok(result.prompt.includes('Do not claim to click or control a desktop/browser'));
  assert.ok(result.prompt.includes('USER TASK:\\nAdd a responsive dashboard.'));
  assert.deepEqual(result.context.includedFiles.sort(), ['package.json', 'src/App.tsx']);
});
