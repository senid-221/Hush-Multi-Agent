export interface CodeBlockInput {
  language: string;
  code: string;
  isClosed: boolean;
}

export interface WebPreviewBundle {
  title: string;
  srcDoc: string;
  htmlCode: string;
  hasCss: boolean;
  hasJs: boolean;
  lineCount: number;
  kind: 'website' | 'system';
  consumedIndexes: number[];
}

const STRUCTURAL_HTML_PATTERN =
  /<(<!doctype|html|head|body|header|nav|main|section|article|aside|footer|form|table|canvas|svg|style|script|button|input|select)\b/i;

const SYSTEM_UI_PATTERN =
  /\b(dashboard|erm|emr|hospital|clinic|pharmacy|inventory|triage|patient|billing|mutuelle|queue|admin|portal|management|pos|analytics|schedule|tracker|crm|erp)\b/i;

export function isPreviewableHtml(code: string, hasBundledAssets = false): boolean {
  const trimmed = code.trim();
  if (!trimmed || !trimmed.includes('<')) return false;

  const isFullDoc = /<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed) || /<body[\s>]/i.test(trimmed);
  if (isFullDoc) return true;

  if (hasBundledAssets && /<[a-z][\s\S]*>/i.test(trimmed)) {
    return true;
  }

  const lineCount = trimmed.split('\n').length;
  return STRUCTURAL_HTML_PATTERN.test(trimmed) && (lineCount >= 6 || trimmed.length >= 180);
}

export function extractTitleFromHtml(html: string): string {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch?.[1]?.trim()) {
    return titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 64);
  }
  const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (h1Match?.[1]) {
    const plain = h1Match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (plain) return plain.slice(0, 64);
  }
  return 'Live Web Preview';
}

export function detectPreviewKind(html: string, title: string): 'website' | 'system' {
  const sample = `${title}\n${html.slice(0, 4000)}`;
  return SYSTEM_UI_PATTERN.test(sample) ? 'system' : 'website';
}

export function assembleWebPreviewSrcDoc(
  htmlCode: string,
  extraCssBlocks: string[] = [],
  extraJsBlocks: string[] = []
): string {
  const trimmed = htmlCode.trim();
  const cssTag =
    extraCssBlocks.length > 0
      ? `<style data-hush-bundle="css">\n${extraCssBlocks.join('\n\n')}\n</style>`
      : '';
  const jsTag =
    extraJsBlocks.length > 0
      ? `<script data-hush-bundle="js">\n${extraJsBlocks.join('\n\n')}\n</script>`
      : '';

  const hasDocShell = /<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed);

  if (!hasDocShell) {
    const title = extractTitleFromHtml(trimmed);
    return [
      '<!DOCTYPE html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8" />',
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      `  <title>${title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>`,
      '  <style>*,*::before,*::after{box-sizing:border-box;} body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}</style>',
      cssTag,
      '</head>',
      '<body>',
      trimmed,
      jsTag,
      '</body>',
      '</html>',
    ]
      .filter(Boolean)
      .join('\n');
  }

  let doc = trimmed;
  if (cssTag) {
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${cssTag}\n</head>`);
    } else if (/<body[\s>]/i.test(doc)) {
      doc = doc.replace(/<body([\s>])/i, `<head>${cssTag}</head>\n<body$1`);
    } else {
      doc = `${cssTag}\n${doc}`;
    }
  }
  if (jsTag) {
    if (/<\/body>/i.test(doc)) {
      doc = doc.replace(/<\/body>/i, `${jsTag}\n</body>`);
    } else if (/<\/html>/i.test(doc)) {
      doc = doc.replace(/<\/html>/i, `${jsTag}\n</html>`);
    } else {
      doc = `${doc}\n${jsTag}`;
    }
  }
  return doc;
}

export function extractWebPreviewBundle(blocks: CodeBlockInput[]): WebPreviewBundle | null {
  const htmlIndexes: number[] = [];
  const cssIndexes: number[] = [];
  const jsIndexes: number[] = [];

  blocks.forEach((b, idx) => {
    if (!b.isClosed) return;
    const lang = b.language.trim().toLowerCase();
    if (lang === 'html' || lang === 'htm' || lang === 'xhtml') {
      htmlIndexes.push(idx);
    } else if (lang === 'css') {
      cssIndexes.push(idx);
    } else if (lang === 'js' || lang === 'javascript') {
      jsIndexes.push(idx);
    }
  });

  if (htmlIndexes.length === 0) return null;

  const hasBundledAssets = cssIndexes.length > 0 || jsIndexes.length > 0;
  // Pick the most complete closed HTML block (prefer full documents or longest previewable block)
  let primaryHtmlIdx = -1;
  let bestScore = -1;
  for (const idx of htmlIndexes) {
    const code = blocks[idx].code;
    if (!isPreviewableHtml(code, hasBundledAssets)) continue;
    const isFull = /<!doctype|<html/i.test(code) ? 100000 : 0;
    const score = isFull + code.length;
    if (score > bestScore) {
      bestScore = score;
      primaryHtmlIdx = idx;
    }
  }

  if (primaryHtmlIdx === -1) return null;

  const primaryHtml = blocks[primaryHtmlIdx].code;
  const extraCss = cssIndexes.map((i) => blocks[i].code);
  const extraJs = jsIndexes.map((i) => blocks[i].code);
  const srcDoc = assembleWebPreviewSrcDoc(primaryHtml, extraCss, extraJs);
  const title = extractTitleFromHtml(srcDoc);
  const kind = detectPreviewKind(srcDoc, title);

  return {
    title,
    srcDoc,
    htmlCode: srcDoc,
    hasCss: extraCss.length > 0 || /<style[\s>]/i.test(primaryHtml),
    hasJs: extraJs.length > 0 || /<script[\s>]/i.test(primaryHtml),
    lineCount: srcDoc.split('\n').length,
    kind,
    consumedIndexes: [primaryHtmlIdx, ...cssIndexes, ...jsIndexes],
  };
}

export function slugifyPreviewFilename(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'hush-preview'}.html`;
}
