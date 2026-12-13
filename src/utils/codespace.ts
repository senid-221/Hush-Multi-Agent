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

export interface WorkspaceAgentContext {
  text: string;
  includedFiles: string[];
  omittedFiles: string[];
  totalFiles: number;
}

/**
 * Build a project-aware prompt context without cutting files in half.
 * Files most likely to matter to the requested task are included first;
 * every path remains visible in the project tree, including omitted files.
 */
export function buildWorkspaceAgentContext(
  files: Array<Pick<WorkspaceFile, 'path' | 'language' | 'code'>>,
  prompt: string,
  maxChars = 96_000
): WorkspaceAgentContext {
  const safeLimit = Math.max(8_000, Math.min(maxChars, 120_000));
  const promptTerms = new Set(
    prompt.toLowerCase().split(/[^a-z0-9+#.-]+/).filter((term) => term.length >= 3)
  );
  const importantConfig = /(^|\/)(package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|tsconfig[^/]*\.json|vite\.config\.[^/]+|next\.config\.[^/]+|angular\.json|README[^/]*|\.env\.example)$/i;

  const ranked = files.map((file, index) => {
    const path = file.path.toLowerCase();
    const searchable = `${path}\n${file.code.slice(0, 20_000).toLowerCase()}`;
    let score = importantConfig.test(file.path) ? 12 : 0;
    for (const term of promptTerms) {
      if (path.includes(term)) score += 8;
      else if (searchable.includes(term)) score += 2;
    }
    if (/^(src\/)?(app|main|index|server)\.[a-z0-9]+$/i.test(file.path)) score += 5;
    return { file, index, score };
  }).sort((left, right) => right.score - left.score || left.index - right.index);

  const tree = files.map((file) => `- ${file.path} (${file.language || 'text'}, ${file.code.length} chars)`).join('\n');
  const header = [
    'PROJECT FILE TREE (all files in this workspace):',
    tree || '(empty workspace)',
    '',
    'CURRENT SOURCE FILES (each included file is complete; no file is truncated):',
  ].join('\n');
  let remaining = Math.max(0, safeLimit - header.length);
  const included: string[] = [];
  const omitted: string[] = [];
  const sections: string[] = [];

  for (const { file } of ranked) {
    const section = `\n===== FILE: ${file.path} =====\n\`\`\`${file.language || 'text'}\n${file.code}\n\`\`\`\n`;
    if (section.length <= remaining) {
      sections.push(section);
      included.push(file.path);
      remaining -= section.length;
    } else {
      omitted.push(file.path);
    }
  }

  const omissionNote = omitted.length
    ? `\nFILES NOT INCLUDED IN THIS PROMPT DUE TO CONTEXT LIMIT (${omitted.length}):\n${omitted.map((path) => `- ${path}`).join('\n')}\nDo not claim to have inspected or changed an omitted file. If the task requires one, ask for it explicitly before making assumptions.\n`
    : '\nAll workspace files are included above.\n';

  return {
    text: header + sections.join('') + omissionNote,
    includedFiles: included,
    omittedFiles: omitted,
    totalFiles: files.length,
  };
}


/**
 * Build the complete HUSH coding-agent instruction from the project's current files.
 * The workflow borrows the useful orchestration pattern from HelloQoder:
 * plan -> implement in stages -> verify -> report, without importing its
 * unrelated application stacks or desktop-control runtime.
 */
export function buildWorkspaceAgentPrompt(
  files: Array<Pick<WorkspaceFile, 'path' | 'language' | 'code'>>,
  request: string,
  maxChars = 96_000
): { prompt: string; context: WorkspaceAgentContext } {
  const context = buildWorkspaceAgentContext(files, request, maxChars);
  const instructions = [
    'You are HUSH Coding Agent working inside the existing Codespace project.',
    'Treat the supplied project tree and complete included files as the source of truth. First identify the project type, entry points, package manager, framework, architecture, and existing test/build commands from the files that are actually included.',
    'Use this execution cycle: (1) understand the requested outcome and constraints, (2) make a short implementation plan naming the files or layers likely to change, (3) implement the smallest coherent multi-file change, (4) review the resulting code for integration issues, security, accessibility, and responsive behavior, and (5) provide exact verification commands and report any unverified items.',
    'Work in small, logically ordered stages. Keep changes consistent across UI, state, API contracts, types, and tests. Do not stop after changing only the visible entry file when related files must change for the feature to work.',
    'Preserve existing product capabilities, unrelated workflows, APIs, authentication, database schema, project theme, icons, typography, spacing, and responsive behavior unless the user explicitly authorizes changing that exact area.',
    'Use project documentation, configuration, and existing source conventions as durable project context. Do not invent dependencies, environment variables, secrets, API endpoints, or files that are not present in the supplied context.',
    'Never print, request, copy, or modify secret values. Do not add secrets to source files. Avoid destructive shell commands, production data changes, deployments, or external side effects unless explicitly requested and supported by an available tool.',
    'If the task depends on a file listed as omitted, do not guess its contents or claim to have inspected it; identify the exact missing path. Never claim that code was executed, tested, previewed, or deployed unless a tool actually performed that action.',
    'When screenshots are supplied, ground visual observations only in what is visible. Do not claim to click or control a desktop/browser unless an actual interaction tool performed that action. For generated web previews, explain what should be visually checked when no screenshot inspection has occurred.',
    'Return complete updated contents only for files you create or modify. Before every code block, write the exact relative path as: File: `src/file.ts`. Use one fenced code block per file and the correct language. Do not return partial diffs, omit required imports, or silently rename existing files.',
    'Finish with a concise summary, the exact test/build commands to run, and any remaining checks or limitations. Do not expose private chain-of-thought; provide only the actionable plan and results.',
    `PROJECT CONTEXT (${context.includedFiles.length}/${context.totalFiles} files included):`,
    context.text,
    `USER TASK:\n${request.trim()}`,
  ];
  return { prompt: instructions.join('\\n\\n'), context };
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
