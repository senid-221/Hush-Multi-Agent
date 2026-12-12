import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleWebPreviewSrcDoc,
  extractWebPreviewBundle,
  isPreviewableHtml,
  slugifyPreviewFilename,
} from './previewBuilder';

test('extractWebPreviewBundle extracts full website HTML with title and kind', () => {
  const bundle = extractWebPreviewBundle([
    {
      language: 'html',
      isClosed: true,
      code: `<!DOCTYPE html>
<html>
  <head><title>Kigali Cyber Café Portal</title><style>body{font-family:sans-serif}</style></head>
  <body><header><h1>Welcome</h1></header><main><button>Start</button></main></body>
</html>`,
    },
  ]);

  assert.ok(bundle);
  assert.equal(bundle.title, 'Kigali Cyber Café Portal');
  assert.equal(bundle.kind, 'system');
  assert.equal(bundle.hasCss, true);
  assert.deepEqual(bundle.consumedIndexes, [0]);
  assert.match(bundle.srcDoc, /<title>Kigali Cyber Café Portal<\/title>/);
});

test('extractWebPreviewBundle merges separate html, css, and js closed blocks', () => {
  const bundle = extractWebPreviewBundle([
    {
      language: 'html',
      isClosed: true,
      code: `<header><h1>Sunrise Bistro</h1></header><main><section><button id="btn">Menu</button></section></main>`,
    },
    {
      language: 'css',
      isClosed: true,
      code: `body { background: #111; color: #fff; }`,
    },
    {
      language: 'javascript',
      isClosed: true,
      code: `document.getElementById('btn').addEventListener('click', () => {});`,
    },
  ]);

  assert.ok(bundle);
  assert.equal(bundle.title, 'Sunrise Bistro');
  assert.equal(bundle.kind, 'website');
  assert.equal(bundle.hasCss, true);
  assert.equal(bundle.hasJs, true);
  assert.deepEqual(bundle.consumedIndexes, [0, 1, 2]);
  assert.match(bundle.srcDoc, /<style data-hush-bundle="css">/);
  assert.match(bundle.srcDoc, /<script data-hush-bundle="js">/);
});

test('extractWebPreviewBundle waits until HTML block closes and skips tiny inline snippets', () => {
  const streaming = extractWebPreviewBundle([
    {
      language: 'html',
      isClosed: false,
      code: '<!DOCTYPE html><html><head><title>In Progress</title></head><body>',
    },
  ]);
  assert.equal(streaming, null);

  assert.equal(isPreviewableHtml('<p>Hello World</p>', false), false);
  const tiny = extractWebPreviewBundle([
    {
      language: 'html',
      isClosed: true,
      code: '<p>Hello World</p>',
    },
  ]);
  assert.equal(tiny, null);
});

test('assembleWebPreviewSrcDoc injects CSS into head and JS into body and slugifies download filename', () => {
  const assembled = assembleWebPreviewSrcDoc(
    '<!DOCTYPE html><html><head><title>Hospital ERM</title></head><body><main>ERM</main></body></html>',
    ['.card { padding: 12px; }'],
    ['console.log("ready");']
  );
  assert.match(assembled, /\.card \{ padding: 12px; \}\n<\/style>\n<\/head>/);
  assert.match(assembled, /console\.log\("ready"\);\n<\/script>\n<\/body>/);
  assert.equal(slugifyPreviewFilename('Kigali Care Hospital ERM!'), 'kigali-care-hospital-erm.html');
});
