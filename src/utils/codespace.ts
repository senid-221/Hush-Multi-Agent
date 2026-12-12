import type { ChatSession } from './chatLogic';
import {
  classifyPromptMode,
  type HushServiceRole,
} from './hushServices';
import {
  extractTitleFromHtml,
  extractWebPreviewBundle,
  type CodeBlockInput,
  type WebPreviewBundle,
} from './previewBuilder';

export const CODESPACE_PATH = '/codespace';

export function isCodespaceRoute(pathname: string): boolean {
  const clean = pathname.trim().toLowerCase();
  return clean === CODESPACE_PATH || clean.startsWith(`${CODESPACE_PATH}/`);
}

export type ParsedMessageBlock =
  | { type: 'text'; lines: string[] }
  | {
      type: 'code';
      codeIndex: number;
      language: string;
      code: string;
      isClosed: boolean;
      precedingLine: string;
    };

export function parseMarkdownBlocks(rawText: string): {
  blocks: ParsedMessageBlock[];
  codeBlocks: CodeBlockInput[];
  precedingLines: string[];
} {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedMessageBlock[] = [];
  const codeBlocks: CodeBlockInput[] = [];
  const precedingLines: string[] = [];
  let textLines: string[] = [];
  let inCode = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let lastNonEmptyLine = '';

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = /^```([a-zA-Z0-9_+-]*)\s*$/.exec(trimmed);

    if (!inCode && fenceMatch) {
      if (textLines.length > 0) {
        blocks.push({ type: 'text', lines: textLines });
        textLines = [];
      }
      inCode = true;
      codeLang = fenceMatch[1] || 'code';
      codeLines = [];
      continue;
    }

    if (inCode && trimmed.startsWith('```')) {
      const code = codeLines.join('\n');
      const codeIndex = codeBlocks.length;
      codeBlocks.push({ language: codeLang, code, isClosed: true });
      precedingLines.push(lastNonEmptyLine);
      blocks.push({
        type: 'code',
        codeIndex,
        language: codeLang,
        code,
        isClosed: true,
        precedingLine: lastNonEmptyLine,
      });
      inCode = false;
      codeLang = '';
      codeLines = [];
      lastNonEmptyLine = '';
      continue;
    }

    if (inCode) {
      codeLines.push(line);
    } else {
      textLines.push(line);
      if (trimmed) {
        lastNonEmptyLine = trimmed;
      }
    }
  }

  if (inCode && codeLines.length > 0) {
    const code = codeLines.join('\n');
    const codeIndex = codeBlocks.length;
    codeBlocks.push({ language: codeLang, code, isClosed: false });
    precedingLines.push(lastNonEmptyLine);
    blocks.push({
      type: 'code',
      codeIndex,
      language: codeLang,
      code,
      isClosed: false,
      precedingLine: lastNonEmptyLine,
    });
  } else if (textLines.length > 0) {
    blocks.push({ type: 'text', lines: textLines });
  }

  return { blocks, codeBlocks, precedingLines };
}

export interface WorkspaceFile {
  id: string;
  codeIndex: number;
  path: string;
  language: string;
  code: string;
  lineCount: number;
  isClosed: boolean;
}

export interface WorkspaceProject {
  messageId: string;
  title: string;
  kind: 'website' | 'system' | 'code';
  files: WorkspaceFile[];
  previewBundle: WebPreviewBundle | null;
  consumedIndexes: number[];
  isStreaming: boolean;
  hasClosedArtifacts: boolean;
}

const DEFAULT_FILENAMES_BY_LANG: Record<string, { base: string; ext: string }> = {
  html: { base: 'index', ext: 'html' },
  htm: { base: 'index', ext: 'html' },
  xhtml: { base: 'index', ext: 'html' },
  css: { base: 'styles', ext: 'css' },
  scss: { base: 'styles', ext: 'scss' },
  js: { base: 'app', ext: 'js' },
  javascript: { base: 'app', ext: 'js' },
  ts: { base: 'main', ext: 'ts' },
  typescript: { base: 'main', ext: 'ts' },
  tsx: { base: 'App', ext: 'tsx' },
  jsx: { base: 'App', ext: 'jsx' },
  py: { base: 'main', ext: 'py' },
  python: { base: 'main', ext: 'py' },
  cpp: { base: 'main', ext: 'cpp' },
  'c++': { base: 'main', ext: 'cpp' },
  c: { base: 'main', ext: 'c' },
  sql: { base: 'schema', ext: 'sql' },
  json: { base: 'package', ext: 'json' },
  yaml: { base: 'config', ext: 'yaml' },
  yml: { base: 'config', ext: 'yml' },
  angular: { base: 'component', ext: 'ts' },
  java: { base: 'Main', ext: 'java' },
  go: { base: 'main', ext: 'go' },
  rust: { base: 'main', ext: 'rs' },
  rs: { base: 'main', ext: 'rs' },
  bash: { base: 'run', ext: 'sh' },
  sh: { base: 'run', ext: 'sh' },
  shell: { base: 'run', ext: 'sh' },
};

const SHELL_ONLY_LANGS = new Set(['bash', 'sh', 'shell', 'zsh', 'powershell', 'cmd', 'txt', 'text', 'plaintext']);

const WORKSPACE_LANGS = new Set([
  'html',
  'htm',
  'xhtml',
  'css',
  'scss',
  'js',
  'javascript',
  'ts',
  'typescript',
  'tsx',
  'jsx',
  'py',
  'python',
  'cpp',
  'c++',
  'c',
  'sql',
  'java',
  'go',
  'rust',
  'rs',
  'php',
  'vue',
  'svelte',
  'angular',
]);

function extractExplicitFilename(
  firstCodeLine: string,
  precedingLine: string,
  lang: string
): string | null {
  const commentFileMatch =
    /^(?:\/\/|#|\/\*|<!--)\s*([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]{1,8})(?:\s*(?:\*\/|-->))?$/.exec(
      firstCodeLine.trim()
    );
  if (commentFileMatch?.[1]) {
    return commentFileMatch[1].replace(/^\/+/, '');
  }

  const precedingMatch =
    /(?:`|\*\*|File:\s*)([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]{1,8})(?:`|\*\*)?/i.exec(
      precedingLine
    );
  if (precedingMatch?.[1]) {
    const candidate = precedingMatch[1].replace(/^\/+/, '');
    const presetExt = DEFAULT_FILENAMES_BY_LANG[lang]?.ext;
    if (!presetExt || candidate.toLowerCase().endsWith(`.${presetExt}`)) {
      return candidate;
    }
  }

  return null;
}

function allocateUniqueFilename(
  rawLang: string,
  firstCodeLine: string,
  precedingLine: string,
  usedNames: Set<string>
): string {
  const lang = rawLang.trim().toLowerCase() || 'code';
  const explicit = extractExplicitFilename(firstCodeLine, precedingLine, lang);
  let candidate = explicit ?? '';

  if (!candidate) {
    const preset = DEFAULT_FILENAMES_BY_LANG[lang] ?? {
      base: 'module',
      ext: lang === 'code' ? 'txt' : lang.replace(/[^a-z0-9]/g, '') || 'txt',
    };
    candidate = `${preset.base}.${preset.ext}`;
  }

  if (!usedNames.has(candidate)) {
    usedNames.add(candidate);
    return candidate;
  }

  const dotIdx = candidate.lastIndexOf('.');
  const stem = dotIdx > 0 ? candidate.slice(0, dotIdx) : candidate;
  const ext = dotIdx > 0 ? candidate.slice(dotIdx) : '';
  let n = 2;
  while (usedNames.has(`${stem}-${n}${ext}`)) {
    n += 1;
  }
  const unique = `${stem}-${n}${ext}`;
  usedNames.add(unique);
  return unique;
}

export function extractWorkspaceProject(params: {
  messageId: string;
  text: string;
  isStreaming?: boolean;
}): WorkspaceProject | null {
  const { messageId, text, isStreaming = false } = params;
  if (!text || !text.includes('```')) return null;

  const { codeBlocks, precedingLines } = parseMarkdownBlocks(text);
  if (codeBlocks.length === 0) return null;

  const previewBundle = extractWebPreviewBundle(codeBlocks);
  const usedNames = new Set<string>();

  const files: WorkspaceFile[] = codeBlocks.map((block, idx) => {
    const lang = block.language.trim().toLowerCase() || 'code';
    const firstLine = block.code.split('\n')[0] ?? '';
    const path = allocateUniqueFilename(
      lang,
      firstLine,
      precedingLines[idx] ?? '',
      usedNames
    );
    return {
      id: `ws-file-${idx}-${path}`,
      codeIndex: idx,
      path,
      language: lang,
      code: block.code,
      lineCount: block.code ? block.code.split('\n').length : 0,
      isClosed: block.isClosed,
    };
  });

  const nonShellFiles = files.filter((f) => !SHELL_ONLY_LANGS.has(f.language));
  const hasSubstantiveCode = nonShellFiles.some(
    (f) => f.lineCount >= 4 || f.code.trim().length >= 80
  );
  const hasStreamingWeb =
    isStreaming &&
    files.some(
      (f) =>
        ['html', 'htm', 'xhtml'].includes(f.language) &&
        (f.lineCount >= 4 || f.code.includes('<'))
    );

  if (!previewBundle && !hasSubstantiveCode && nonShellFiles.length < 2 && !hasStreamingWeb) {
    return null;
  }

  let title = previewBundle?.title ?? '';
  if (!title) {
    const htmlFile = files.find((f) => ['html', 'htm', 'xhtml'].includes(f.language));
    if (htmlFile) {
      title = extractTitleFromHtml(htmlFile.code);
    } else if (files[0]) {
      title = `Code Workspace · ${files[0].path}`;
    } else {
      title = 'Code Workspace';
    }
  }

  const kind: WorkspaceProject['kind'] = previewBundle
    ? previewBundle.kind
    : nonShellFiles.some((f) =>
          /\b(hospital|erm|emr|patient|pharmacy|mutuelle|schema|clinic)\b/i.test(f.code)
        )
      ? 'system'
      : 'code';

  const consumedIndexes = previewBundle
    ? Array.from(new Set([...previewBundle.consumedIndexes, ...files.map((f) => f.codeIndex)]))
    : files.filter((f) => !SHELL_ONLY_LANGS.has(f.language) || files.length >= 2).map((f) => f.codeIndex);

  return {
    messageId,
    title,
    kind,
    files,
    previewBundle,
    consumedIndexes,
    isStreaming,
    hasClosedArtifacts: files.some((f) => f.isClosed),
  };
}

const CODE_BUILD_PROMPT_PATTERN =
  /\b(website|web\s*app|webpage|landing\s*page|portal|dashboard|erm|emr|hospital\s+management|software|frontend|backend|fullstack|full-stack|angular|react|node\.?js|express|fastapi|python|c\+\+|cpp|html|css|javascript|typescript|code\s*workspace|codespace|component|api\s+endpoint|database\s+schema|sql|build\s+a\s+|create\s+a\s+|scaffold|kora\s+urubuga|urubuga|sisitemu|system)\b/i;

export function shouldAutoOpenCodespace(params: {
  text: string;
  serviceRole: HushServiceRole;
  promptText: string;
  isStreaming: boolean;
}): boolean {
  const mode = classifyPromptMode({
    text: params.promptText,
    serviceRole: params.serviceRole,
  });
  if (mode === 'conversation') {
    return false;
  }

  const { codeBlocks } = parseMarkdownBlocks(params.text);
  if (codeBlocks.length === 0) {
    return false;
  }

  const previewBundle = extractWebPreviewBundle(codeBlocks);
  if (previewBundle) {
    return true;
  }

  const isBuildRole =
    params.serviceRole === 'coding-agent' || params.serviceRole === 'erm-systems';
  const hasBuildPromptIntent = CODE_BUILD_PROMPT_PATTERN.test(params.promptText);

  if (!isBuildRole && !hasBuildPromptIntent) {
    return false;
  }

  return codeBlocks.some((block) => {
    const lang = block.language.trim().toLowerCase();
    if (!WORKSPACE_LANGS.has(lang)) return false;
    const lines = block.code.split('\n').length;
    if (params.isStreaming) {
      return lines >= 4 || ['html', 'htm', 'xhtml'].includes(lang);
    }
    return lines >= 4 || block.code.trim().length >= 80;
  });
}

export function findLatestWorkspaceInChat(
  chat: ChatSession | null,
  options?: {
    streamingMessageId?: string | null;
    preferredMessageId?: string | null;
  }
): WorkspaceProject | null {
  if (!chat || chat.messages.length === 0) return null;

  if (options?.preferredMessageId) {
    const target = chat.messages.find(
      (m) => m.id === options.preferredMessageId && m.role === 'assistant'
    );
    if (target) {
      const proj = extractWorkspaceProject({
        messageId: target.id,
        text: target.text,
        isStreaming: options?.streamingMessageId === target.id,
      });
      if (proj) return proj;
    }
  }

  for (let i = chat.messages.length - 1; i >= 0; i -= 1) {
    const msg = chat.messages[i];
    if (msg.role !== 'assistant' || !msg.text) continue;
    const proj = extractWorkspaceProject({
      messageId: msg.id,
      text: msg.text,
      isStreaming: options?.streamingMessageId === msg.id,
    });
    if (proj) return proj;
  }

  return null;
}
