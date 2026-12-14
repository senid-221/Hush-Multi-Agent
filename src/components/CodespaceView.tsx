import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  FileType,
  Braces,
  Image as ImageIcon,
  Folder,
  FolderOpen,
  GitBranch,
  GitPullRequest,
  Bug,
  Puzzle,
  Settings,
  Search,
  Loader2,
  Maximize2,
  Monitor,
  Moon,
  PanelLeft,
  PanelLeftClose,
  RotateCw,
  QrCode,
  Terminal,
  Play,
  Smartphone,
  Square,
  SquarePen,
  Sun,
  X,
} from 'lucide-react';
import type {
  ActionStep,
  ChatMessage,
  GroundingSource,
  ThemeMode,
} from '../utils/chatLogic';
import { buildWorkspaceAgentPrompt, extractWorkspaceProject, type WorkspaceProject } from '../utils/codespace';
import type {
  HushServiceRole,
  PromptInteractionMode,
  TaskSummaryCard,
} from '../utils/hushServices';
import { slugifyPreviewFilename } from '../utils/previewBuilder';
import type { AgentMotionState } from '../utils/mascotMotion';
import { LiveActionTrail, SourcesList, TaskCardsList } from './ActionProgressList';
import { FormattedMessage } from './FormattedMessage';
import { HushMascot } from './HushMascot';

interface CodespaceViewProps {
  project: WorkspaceProject | null;
  messages: ChatMessage[];
  isProcessing: boolean;
  agentState: AgentMotionState;
  deliveryMode: string;
  pendingInteractionMode: PromptInteractionMode;
  pendingActions: ActionStep[];
  pendingTaskCards: TaskSummaryCard[];
  pendingSources: GroundingSource[];
  inputText: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onChangeInputText: (next: string) => void;
  onSendPrompt: (
    promptOverride?: string,
    options?: { serviceRoleOverride?: HushServiceRole }
  ) => void;
  onStopGeneration: () => void;
  onSelectWorkspaceMessage: (messageId: string) => void;
  onExitCodespace: () => void;
  onNewWorkspaceChat: () => void;
}

type WorkspaceViewMode = 'preview' | 'code' | 'split';

function getWorkspaceFileIcon(path: string, active: boolean) {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  const className = `h-3.5 w-3.5 shrink-0 ${active ? 'text-violet-200' : 'text-slate-400'}`;
  if (['tsx', 'jsx'].includes(extension)) return <Braces className={className} />;
  if (['ts', 'js', 'mjs', 'cjs', 'py', 'java', 'go', 'rs', 'cpp', 'c', 'h'].includes(extension)) return <FileCode2 className={className} />;
  if (['json', 'jsonc'].includes(extension)) return <FileJson className={className} />;
  if (['css', 'scss', 'sass', 'less', 'html', 'htm', 'xml', 'svg'].includes(extension)) return <FileType className={className} />;
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico'].includes(extension)) return <ImageIcon className={className} />;
  if (['md', 'txt', 'log', 'csv'].includes(extension)) return <FileText className={className} />;
  return <FileCode2 className={className} />;
}

function getSuggestedTerminalCommand(project: WorkspaceProject | null): string {
  if (!project) return 'ls -la';

  const packageFile = project.files.find((file) => file.path === 'package.json');
  if (packageFile) {
    try {
      const manifest = JSON.parse(packageFile.code) as { scripts?: Record<string, unknown> };
      const scripts = manifest.scripts ?? {};
      if (typeof scripts.test === 'string') return 'npm test';
      if (typeof scripts.build === 'string') return 'npm run build';
      if (typeof scripts.dev === 'string') return 'npm run dev';
    } catch {
      // An invalid or incomplete package.json should not trigger an npm command.
    }
  }

  const hasPythonEntry = project.files.some((file) => file.path === 'main.py');
  if (hasPythonEntry) return 'python main.py';

  const hasNodeEntry = project.files.some((file) => file.path === 'index.js' || file.path === 'server.js');
  if (hasNodeEntry) return project.files.some((file) => file.path === 'package.json') ? 'npm start' : 'node index.js';

  // Static HTML/CSS/JS projects are previewed in the Preview pane; do not
  // suggest npm test when there is no package manifest or test script.
  return 'ls -la';
}

const STARTER_TEMPLATES: Array<{
  title: string;
  subtitle: string;
  role: HushServiceRole;
  prompt: string;
}> = [
  {
    title: 'Modern Responsive Website',
    subtitle: 'Landing page with navigation, services & form validation',
    role: 'coding-agent',
    prompt:
      'Build a modern responsive landing page in HTML, CSS, and JavaScript with accessible navigation and form validation.',
  },
  {
    title: 'Hospital Management ERM',
    subtitle: 'Patient EMR, OPD/IPD triage, pharmacy stock & Mutuelle billing',
    role: 'erm-systems',
    prompt:
      'Design and scaffold a complete Hospital Management System ERM with patient EMR, OPD/IPD, pharmacy, lab, billing, and RBAC.',
  },
  {
    title: 'Angular + Node.js REST API',
    subtitle: 'Standalone Angular component paired with Express TypeScript routes',
    role: 'coding-agent',
    prompt:
      'Write an Angular standalone component and a matching Node.js Express TypeScript REST endpoint with validation.',
  },
  {
    title: 'Python & C++ Module',
    subtitle: 'FastAPI service paired with high-performance C++17 processor',
    role: 'coding-agent',
    prompt:
      'Write a clean Python FastAPI service and a high-performance C++17 data processor with unit test examples.',
  },
];

export const CodespaceView: React.FC<CodespaceViewProps> = ({
  project,
  messages,
  isProcessing,
  agentState,
  deliveryMode,
  pendingInteractionMode,
  pendingActions,
  pendingTaskCards,
  pendingSources,
  inputText,
  theme,
  onToggleTheme,
  onChangeInputText,
  onSendPrompt,
  onStopGeneration,
  onSelectWorkspaceMessage,
  onExitCodespace,
  onNewWorkspaceChat,
}) => {
  const [restoredProject, setRestoredProject] = useState<WorkspaceProject | null>(null);
  const workspaceProject = project ?? restoredProject;
  const hasPreview = Boolean(workspaceProject?.previewBundle);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>(
    hasPreview || isProcessing ? 'preview' : 'code'
  );
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [mobilePane, setMobilePane] = useState<'workspace' | 'assistant'>('workspace');
  const [activeFileId, setActiveFileId] = useState<string>('');
  const [fileSearch, setFileSearch] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState('');
  const [fileDrafts, setFileDrafts] = useState<Record<string, string>>({});
  const activePreviewBundle = useMemo(() => {
    if (!workspaceProject) return null;
    const source = workspaceProject.files.map((file) => {
      const code = fileDrafts[file.id] ?? file.code;
      return `File: ${file.path}\n\`\`\`${file.language || 'text'}\n${code}\n\`\`\``;
    }).join('\n\n');
    return extractWorkspaceProject({ messageId: workspaceProject.messageId, text: source })?.previewBundle
      ?? workspaceProject.previewBundle;
  }, [workspaceProject, fileDrafts]);
  const [terminalCommand, setTerminalCommand] = useState('ls -la');
  const [terminalOutput, setTerminalOutput] = useState('Isolated terminal is ready when a runner is connected.');
  const [terminalRunning, setTerminalRunning] = useState(false);
  const [terminalError, setTerminalError] = useState('');
  const threadScrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  // A newly generated assistant artifact is a new workspace revision. Clear editor drafts
  // from the previous artifact so stale local text cannot mask the agent's updated files.
  useEffect(() => {
    setFileDrafts({});
    setActiveFileId(workspaceProject?.files[0]?.id ?? '');
    setTerminalCommand(getSuggestedTerminalCommand(workspaceProject));
  }, [workspaceProject?.messageId]);

  useEffect(() => {
    if (project || restoredProject) return;
    let cancelled = false;
    fetch('/api/auth/codespace/workspaces/latest', { credentials: 'same-origin' })
      .then((response) => response.ok ? response.json() : null)
      .then((payload: { workspace?: { id: string; title: string; kind: string; files: unknown } } | null) => {
        const saved = payload?.workspace;
        if (cancelled || !saved || !Array.isArray(saved.files)) return;
        const markdown = (saved.files as Array<{ path?: string; language?: string; code?: string }>)
          .filter((file) => typeof file.path === 'string' && typeof file.code === 'string')
          .map((file) => `File: ${file.path}\n\`\`\`${file.language || 'text'}\n${file.code}\n\`\`\``)
          .join('\n\n');
        const restored = extractWorkspaceProject({ messageId: saved.id, text: markdown });
        if (restored) {
          restored.title = saved.title || restored.title;
          restored.kind = ['website', 'system', 'code'].includes(saved.kind) ? saved.kind as WorkspaceProject['kind'] : restored.kind;
          setRestoredProject(restored);
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [project, restoredProject]);

  useEffect(() => {
    if (!workspaceProject || workspaceProject.files.length === 0) return;
    const timeout = window.setTimeout(() => {
      const files = workspaceProject.files.map((file) => ({
        id: file.id,
        path: file.path,
        language: file.language,
        code: fileDrafts[file.id] ?? file.code,
      }));
      void fetch('/api/auth/codespace/workspaces', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: workspaceProject.messageId.startsWith('workspace-') ? workspaceProject.messageId : `workspace-${workspaceProject.messageId}`,
          title: workspaceProject.title,
          kind: workspaceProject.kind,
          files,
        }),
      }).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [workspaceProject, fileDrafts]);

  // Sync default mode when switching between previewable web/system projects and code-only modules
  useEffect(() => {
    if (!workspaceProject) return;
    if (activePreviewBundle) {
      setViewMode((cur) => (cur === 'code' || cur === 'split' ? cur : 'preview'));
    } else if (!isProcessing) {
      setViewMode('code');
    }
  }, [workspaceProject?.messageId, Boolean(activePreviewBundle), isProcessing]);

  // Keep selected file valid across workspaceProject updates
  const selectedFile = useMemo(() => {
    if (!workspaceProject || workspaceProject.files.length === 0) return null;
    return (
      workspaceProject.files.find((f) => f.id === activeFileId) ??
      workspaceProject.files.find((f) => ['html', 'htm', 'xhtml'].includes(f.language)) ??
      workspaceProject.files[0]
    );
  }, [workspaceProject, activeFileId]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  useEffect(() => {
    const el = threadScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, pendingActions.length, isProcessing]);

  const activeSourceText =
    viewMode === 'preview' && activePreviewBundle
      ? activePreviewBundle.htmlCode
      : selectedFile
        ? fileDrafts[selectedFile.id] ?? selectedFile.code
        : activePreviewBundle?.htmlCode ?? '';

  const handleRunTerminalCommand = async () => {
    if (!workspaceProject || !terminalCommand.trim() || terminalRunning) return;
    setTerminalRunning(true);
    setTerminalError('');
    setTerminalOutput('$ ' + terminalCommand.trim() + '\\n');
    const workspaceId = workspaceProject.messageId.startsWith('workspace-')
      ? workspaceProject.messageId
      : `workspace-${workspaceProject.messageId}`;
    try {
      const files = workspaceProject.files.map((file) => ({
        id: file.id,
        path: file.path,
        language: file.language,
        code: fileDrafts[file.id] ?? file.code,
      }));
      const saved = await fetch('/api/auth/codespace/workspaces', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: workspaceId, title: workspaceProject.title, kind: workspaceProject.kind, files }),
      });
      if (!saved.ok) throw new Error(saved.status === 401 ? 'Sign in to run commands in a persistent workspace.' : 'Could not save workspace before execution.');
      const response = await fetch('/api/auth/codespace/execute', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, command: terminalCommand.trim() }),
      });
      const result = await response.json() as { stdout?: string; stderr?: string; exitCode?: number; durationMs?: number; message?: string };
      if (!response.ok) throw new Error(result.message || 'Runner request failed.');
      const output = [result.stdout, result.stderr ? `\\n${result.stderr}` : ''].filter(Boolean).join('');
      setTerminalOutput(`$ ${terminalCommand.trim()}\\n${output || '(no output)'}\\n\\n[exit ${result.exitCode ?? 1} · ${result.durationMs ?? 0} ms]`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Terminal execution failed.';
      setTerminalError(message);
      setTerminalOutput((current) => `${current}\\n${message}`);
    } finally {
      setTerminalRunning(false);
    }
  };

  const handleSendWorkspacePrompt = () => {
    const request = inputText.trim();
    if (!request) return;
    const files = workspaceProject?.files ?? [];
    if (files.length === 0) {
      onSendPrompt(request, { serviceRoleOverride: 'coding-agent' });
      return;
    }
    const currentFiles = files.map((file) => ({
      path: file.path,
      language: file.language,
      code: fileDrafts[file.id] ?? file.code,
    }));
    const agentPrompt = buildWorkspaceAgentPrompt(currentFiles, request);
    onSendPrompt(agentPrompt.prompt,
      { serviceRoleOverride: 'coding-agent' }
    );
  };

  const handleStartE2BPreview = async () => {
    if (!workspaceProject || shareLoading) return;
    setShareLoading(true);
    setShareError('');
    try {
      const workspaceId = workspaceProject.messageId.startsWith('workspace-')
        ? workspaceProject.messageId
        : `workspace-${workspaceProject.messageId}`;
      const files = workspaceProject.files.map((file) => ({
        id: file.id,
        path: file.path,
        language: file.language,
        code: fileDrafts[file.id] ?? file.code,
      }));
      const saved = await fetch('/api/auth/codespace/workspaces', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: workspaceId, title: workspaceProject.title, kind: workspaceProject.kind, files }),
      });
      if (!saved.ok) throw new Error(saved.status === 401 ? 'Sign in to start an E2B live preview.' : 'Could not save the workspace before preview.');
      const response = await fetch('/api/auth/codespace/preview/start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId }),
      });
      const payload = await response.json() as { url?: string; message?: string; code?: string; stage?: string; detail?: string };
      if (!response.ok || !payload.url) {
        const diagnostic = payload.code ? ` [${payload.code}]` : '';
        const detail = payload.detail ? ` Details: ${payload.detail}` : '';
        throw new Error(`${payload.message || 'E2B could not start the live preview.'}${diagnostic}${detail}`);
      }
      setShareUrl(payload.url);
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'E2B live preview is unavailable.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleCreateShare = async () => {
    if (!activePreviewBundle || shareLoading) return;
    setShareLoading(true);
    setShareError('');
    try {
      const response = await fetch('/api/previews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ html: activePreviewBundle.srcDoc }),
      });
      if (!response.ok) throw new Error('Could not create a shareable preview. Please try again.');
      const payload = (await response.json()) as { id?: string };
      if (!payload.id) throw new Error('The preview service returned an invalid link.');
      setShareUrl(`${window.location.origin}/preview/${encodeURIComponent(payload.id)}`);
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'Preview sharing is unavailable.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopy = () => {
    if (!activeSourceText) return;
    navigator.clipboard?.writeText(activeSourceText).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const content =
      activePreviewBundle && (viewMode === 'preview' || !selectedFile)
        ? activePreviewBundle.htmlCode
        : selectedFile ? fileDrafts[selectedFile.id] ?? selectedFile.code : '';
    if (!content) return;
    const filename =
      activePreviewBundle && (viewMode === 'preview' || !selectedFile)
        ? slugifyPreviewFilename(workspaceProject?.title ?? 'HUSH Preview')
        : selectedFile?.path.split('/').pop() || 'code.txt';
    const mime = filename.endsWith('.html') ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const showPreviewPane = viewMode === 'preview' || viewMode === 'split';
  const showCodePane = viewMode === 'code' || viewMode === 'split';

  const renderPreviewSurface = (isExpandedModal: boolean) => {
    if (activePreviewBundle) {
      return (
        <div
          className={`flex w-full justify-center overflow-auto bg-[var(--hush-card2)] ${
            viewport === 'mobile' ? 'p-4 sm:p-6' : ''
          } ${isExpandedModal ? 'min-h-0 flex-1' : 'min-h-0 flex-1'}`}
        >
          <iframe
            key={`${workspaceProject?.messageId ?? 'preview'}-${reloadNonce}`}
            title={workspaceProject?.title ?? 'Live Preview'}
            srcDoc={activePreviewBundle.srcDoc}
            sandbox="allow-scripts allow-forms"
            referrerPolicy="no-referrer"
            data-testid={isExpandedModal ? 'codespace-fullscreen-iframe' : 'codespace-preview-iframe'}
            className={`h-full border-0 bg-white transition-all duration-200 ${
              viewport === 'mobile'
                ? 'w-[390px] max-w-full rounded-xl shadow-2xl'
                : 'w-full'
            }`}
          />
        </div>
      );
    }

    if (isProcessing) {
      return (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="hush-tile-glow flex h-14 w-14 items-center justify-center rounded-2xl bg-white">
            <HushMascot size={40} mood="processing" agentState={agentState} />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-lg font-medium text-[var(--hush-ink)]">
              Building live workspace…
            </h2>
            <p className="text-sm text-[var(--hush-muted)]">
              Hush is generating the source files and assembling your interactive preview.
            </p>
          </div>
          {workspaceProject && workspaceProject.files.length > 0 && (
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-3.5 py-2 text-xs font-medium text-[var(--hush-ink)] hover:border-[var(--hush-accent)]/70"
            >
              <Code2 className="h-4 w-4 text-[var(--hush-accent-soft)]" />
              <span>Watch live code ({workspaceProject.files.length} files)</span>
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <FileCode2 className="h-8 w-8 text-[var(--hush-muted)]" />
        <p className="font-display text-base font-medium text-[var(--hush-ink)]">
          Code-only module
        </p>
        <p className="max-w-md text-xs text-[var(--hush-muted)]">
          This output contains backend or CLI source code without an HTML frontend document. Switch to the Code tab to inspect or copy every file.
        </p>
        <button
          type="button"
          onClick={() => setViewMode('code')}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--hush-accent)] px-4 py-2 text-xs font-medium text-white"
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>Inspect Source Code</span>
        </button>
      </div>
    );
  };

  return (
    <div
      data-testid="codespace-workspace"
      className="flex h-full w-full flex-col overflow-hidden bg-[var(--hush-bg)] text-[var(--hush-ink)]"
    >
      {/* Top Bar Contract: Left navigation + title | Center view tabs | Right actions */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 sm:px-5">
        {/* Zone 1: Back to chat & workspaceProject title */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onExitCodespace}
            aria-label="Back to chat"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-3 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setAssistantOpen((v) => !v)}
            aria-label={assistantOpen ? 'Hide assistant panel' : 'Show assistant panel'}
            aria-pressed={assistantOpen}
            className="hidden md:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--hush-muted)] transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            {assistantOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeft className="h-4 w-4" />
            )}
          </button>

          <div className="min-w-0 pl-1">
            <h1 className="truncate font-display text-sm font-semibold text-[var(--hush-ink)] max-w-[200px] sm:max-w-[300px]">
              {workspaceProject?.title || 'Code Workspace'}
            </h1>
          </div>
        </div>

        {/* Zone 2: View Switcher (Preview | Code | Split) */}
        <div
          role="tablist"
          aria-label="Code workspace view"
          className="flex shrink-0 items-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'preview'}
            onClick={() => setViewMode('preview')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'preview'
                ? 'bg-[var(--hush-accent)] text-white'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'code'}
            onClick={() => setViewMode('code')}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'code'
                ? 'bg-[var(--hush-accent)] text-white'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Code</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`hidden lg:inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'split'
                ? 'bg-[var(--hush-accent)] text-white'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span>Split</span>
          </button>
        </div>

        {/* Zone 3: Viewport, Copy, Download, Fullscreen, Theme */}
        <div className="flex shrink-0 items-center gap-1.5">
          {showPreviewPane && hasPreview && (
            <div
              aria-label="Preview viewport size"
              className="hidden sm:flex items-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-0.5"
            >
              <button
                type="button"
                aria-label="Desktop viewport"
                aria-pressed={viewport === 'desktop'}
                onClick={() => setViewport('desktop')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                    : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Mobile viewport"
                aria-pressed={viewport === 'mobile'}
                onClick={() => setViewport('mobile')}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  viewport === 'mobile'
                    ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                    : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {hasPreview && showPreviewPane && (
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label="Refresh live preview"
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] text-[var(--hush-ink)] hover:opacity-90"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          )}

          {hasPreview && showPreviewPane && workspaceProject && (
            <button
              type="button"
              onClick={() => { setShareUrl(''); setShareError(''); void handleStartE2BPreview(); }}
              aria-label="Start E2B live preview and create QR code"
              disabled={shareLoading}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--hush-accent)]/40 bg-[var(--hush-accent)]/10 px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap hover:opacity-90 disabled:opacity-60"
            >
              {shareLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">E2B Live</span>
            </button>
          )}

          {hasPreview && showPreviewPane && (
            <button
              type="button"
              onClick={() => { setShareUrl(''); setShareError(''); void handleCreateShare(); }}
              aria-label="Create QR code for mobile preview"
              disabled={shareLoading}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap hover:opacity-90 disabled:opacity-60"
            >
              {shareLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Share preview</span>
            </button>
          )}

          {activeSourceText && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy active code"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap hover:opacity-90"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden sm:inline text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </button>
          )}

          {activeSourceText && (
            <button
              type="button"
              onClick={handleDownload}
              aria-label="Download source file"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}

          {hasPreview && (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Expand fullscreen preview"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] text-[var(--hush-ink)] hover:opacity-90"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] text-[var(--hush-muted)] hover:text-[var(--hush-ink)]"
          >
            {theme === 'dark' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Pane Switcher (<= 768px) */}
      <div className="flex shrink-0 border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-1.5 md:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[var(--hush-bg)] p-0.5">
          <button
            type="button"
            onClick={() => setMobilePane('workspace')}
            className={`min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap ${
              mobilePane === 'workspace'
                ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                : 'text-[var(--hush-muted)]'
            }`}
          >
            Workspace
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('assistant')}
            className={`min-h-[34px] rounded-lg text-xs font-medium whitespace-nowrap ${
              mobilePane === 'assistant'
                ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                : 'text-[var(--hush-muted)]'
            }`}
          >
            Assistant
          </button>
        </div>
      </div>

      {/* Main IDE workspace: project explorer, editor, and HUSH AI panel */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <nav aria-label="IDE activity bar" className="hidden md:flex w-10 shrink-0 flex-col items-center justify-between border-r border-white/10 bg-[#10162f] py-3">
          <div className="flex flex-col items-center gap-3">
            <button type="button" aria-label="Explorer" title="Explorer" className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/25"><FolderOpen className="h-[17px] w-[17px]" /></button>
            <button type="button" aria-label="Search files" title="Search files" onClick={() => document.querySelector<HTMLInputElement>('input[aria-label="Filter project files"]')?.focus()} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><Search className="h-[17px] w-[17px]" /></button>
            <button type="button" aria-label="Source control" title="Source control" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><GitBranch className="h-[17px] w-[17px]" /></button>
            <button type="button" aria-label="Pull requests" title="Pull requests" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><GitPullRequest className="h-[17px] w-[17px]" /></button>
            <button type="button" aria-label="Extensions" title="Extensions" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><Puzzle className="h-[17px] w-[17px]" /></button>
          </div>
          <div className="flex flex-col items-center gap-3">
            <button type="button" aria-label="Problems" title="Problems" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><Bug className="h-[17px] w-[17px]" /></button>
            <button type="button" aria-label="IDE settings" title="IDE settings" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[.07] hover:text-white"><Settings className="h-[17px] w-[17px]" /></button>
          </div>
        </nav>
        <aside aria-label="Project explorer" className="hidden md:flex w-[168px] lg:w-[190px] shrink-0 flex-col border-r border-[var(--hush-line)] bg-[#111936]/95">
          <div className="flex h-10 items-center justify-between border-b border-white/10 px-3 text-[10px] font-semibold uppercase tracking-[.14em] text-slate-400"><span>Explorer</span><Folder className="h-3.5 w-3.5" /></div>
          <div className="border-b border-white/10 p-2"><label className="flex h-8 items-center gap-2 rounded-md border border-white/10 bg-black/15 px-2 text-slate-400"><Search className="h-3.5 w-3.5 shrink-0" /><input value={fileSearch} onChange={(event) => setFileSearch(event.target.value)} placeholder="Filter files" aria-label="Filter project files" className="min-w-0 w-full bg-transparent text-[11px] text-slate-200 outline-none placeholder:text-slate-500" /></label></div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
            <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><Folder className="h-3.5 w-3.5 text-violet-300" /><span className="truncate">{workspaceProject?.title || "WORKSPACE"}</span></div>
            {workspaceProject?.files.filter((file) => file.path.toLowerCase().includes(fileSearch.toLowerCase())).map((file) => {
              const active = selectedFile?.id === file.id;
              const filename = file.path.split("/").pop() || file.path;
              const depth = Math.min(file.path.split("/").length - 1, 3);
              return <button key={file.id} type="button" onClick={() => { setActiveFileId(file.id); setViewMode("code"); setMobilePane("workspace"); }} aria-current={active ? "true" : undefined} className={`flex min-h-8 items-center gap-2 rounded-md px-2 text-left text-[11px] transition-colors ${active ? "bg-violet-500/20 text-white ring-1 ring-violet-400/25" : "text-slate-300 hover:bg-white/[.06]"}`} style={{ paddingLeft: 8 + depth * 10 }}>{getWorkspaceFileIcon(file.path, active)}<span className="truncate">{filename}</span></button>;
            })}
            {workspaceProject && workspaceProject.files.filter((file) => file.path.toLowerCase().includes(fileSearch.toLowerCase())).length === 0 && <p className="px-2 py-3 text-[10px] text-slate-500">No matching files</p>}
            {!workspaceProject && <p className="px-2 py-3 text-[10px] text-slate-500">Files will appear here when HUSH creates your project.</p>}
          </div>
          <div className="border-t border-white/10 p-2 text-[10px] text-slate-500"><div className="flex items-center gap-1.5"><GitBranch className="h-3 w-3" />main</div><div className="mt-1 truncate">{workspaceProject?.files.length ?? 0} files in workspace</div></div>
        </aside>
        {/* HUSH AI Assistant */}
        {(assistantOpen || mobilePane === 'assistant') && (
          <aside
            aria-label="Hush build assistant"
            className={`${
              mobilePane === 'assistant' ? 'flex w-full' : 'hidden'
            } ${
              assistantOpen ? 'md:flex md:w-[276px] lg:w-[300px] xl:w-[320px]' : 'md:hidden'
            } shrink-0 flex-col border-l border-[var(--hush-line)] bg-[var(--hush-card2)] md:order-3`}
          >
            <div className="flex items-center justify-between border-b border-[var(--hush-line)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <HushMascot
                  size={26}
                  mood={isProcessing ? 'processing' : 'idle'}
                  agentState={isProcessing ? agentState : 'idle'}
                />
                <span className="font-display text-xs font-semibold text-[var(--hush-ink)]">
                  HUSH AI Assistant
                </span>
              </div>
              <button
                type="button"
                onClick={onNewWorkspaceChat}
                aria-label="Start a new HUSH coding conversation"
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-[var(--hush-muted)] hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]"
              >
                <SquarePen className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
            </div>

            <div className="mx-3 mt-3 flex h-9 shrink-0 items-center gap-2 rounded-lg border border-white/10 bg-[#171d3d] px-2.5 text-[10px]">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-violet-500/20 text-violet-200"><Code2 className="h-3 w-3" /></span>
              <span className="min-w-0 flex-1 truncate text-slate-200">HUSH Coding Agent</span>
              <span className={`shrink-0 ${isProcessing ? 'text-amber-300' : 'text-emerald-300'}`}>{isProcessing ? 'Working' : 'Ready'}</span>
            </div>
            <div
              ref={threadScrollRef}
              className="hush-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 py-4"
            >
              {messages.length === 0 && !isProcessing ? (
                <div className="space-y-2 py-4 text-xs leading-relaxed text-[var(--hush-muted)]">
                  <p className="font-medium text-[var(--hush-ink)]">
                    Ready in Code Workspace
                  </p>
                  <p>
                    Ask HUSH to build, debug, explain, or improve your project. Generated files, task progress, and build results stay connected to this workspace.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[90%] rounded-2xl bg-[var(--hush-bubble)] px-3.5 py-2.5 text-sm text-[var(--hush-ink)]">
                          <p className="m-0 whitespace-pre-wrap break-words leading-relaxed">
                            {msg.text}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  const isLastStreaming =
                    isProcessing && idx === messages.length - 1;
                  const isConversationOnly = msg.interactionMode === 'conversation';
                  const isTaskMessage =
                    !isConversationOnly &&
                    (msg.interactionMode === 'task' ||
                      Boolean(msg.actions && msg.actions.length > 0) ||
                      Boolean(msg.reasoning));

                  return (
                    <div key={msg.id} className="space-y-2 text-sm">
                      {isTaskMessage &&
                        (isLastStreaming || deliveryMode === 'task-tracker') &&
                        msg.actions &&
                        msg.actions.length > 0 && (
                          <LiveActionTrail
                            actions={msg.actions}
                            isActive={isLastStreaming}
                          />
                        )}

                      {msg.text && (
                        <div
                          className={
                            msg.isError ? 'text-rose-400' : 'text-[var(--hush-ink)]'
                          }
                        >
                          <FormattedMessage
                            text={msg.text}
                            messageId={msg.id}
                            isStreaming={isLastStreaming}
                            isInCodespace
                            isActiveWorkspaceMessage={workspaceProject?.messageId === msg.id}
                            onOpenCodespace={(targetMsgId) => {
                              onSelectWorkspaceMessage(targetMsgId);
                              setMobilePane('workspace');
                            }}
                          />
                        </div>
                      )}

                      <TaskCardsList cards={msg.taskCards ?? []} />
                      <SourcesList sources={msg.sources ?? []} />
                    </div>
                  );
                })
              )}

              {isProcessing &&
                (messages.length === 0 ||
                  messages[messages.length - 1]?.role === 'user') && (
                  <div className="space-y-2">
                    {pendingInteractionMode === 'task' && (
                      <LiveActionTrail
                        actions={
                          pendingActions.length > 0
                            ? pendingActions
                            : [
                                {
                                  id: 'ws-act-init',
                                  step: 'thinking',
                                  label: "I'm thinking & analyzing your build...",
                                  status: 'active',
                                },
                              ]
                        }
                        isActive
                      />
                    )}
                    <TaskCardsList cards={pendingTaskCards} />
                    <SourcesList sources={pendingSources} />
                  </div>
                )}
            </div>

            {/* Workspace Prompt Composer */}
            <div className="shrink-0 border-t border-[var(--hush-line)] p-3">
              <div className="relative rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-3.5 py-2.5 focus-within:border-[var(--hush-accent)]/70">
                <textarea
                  ref={composerRef}
                  rows={2}
                  value={inputText}
                  onChange={(e) => onChangeInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendWorkspacePrompt();
                    }
                  }}
                  placeholder="Describe what to build or update…"
                  aria-label="Workspace prompt"
                  className="block max-h-32 w-full resize-none bg-transparent pr-11 text-sm leading-relaxed text-[var(--hush-ink)] placeholder:text-[var(--hush-muted)] focus:outline-none"
                />

                {(isProcessing || inputText.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      isProcessing ? onStopGeneration() : handleSendWorkspacePrompt()
                    }
                    aria-label={isProcessing ? 'Stop build' : 'Send workspace prompt'}
                    className="absolute right-2.5 bottom-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--hush-accent)] text-white transition-opacity hover:opacity-95"
                  >
                    {isProcessing ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <ArrowUp className="h-4 w-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}

        {/* Right Code & Live Preview Stage */}
        <section
          aria-label="Workspace editor and live preview"
          className={`${
            mobilePane === 'workspace' ? 'flex' : 'hidden md:flex'
          } order-2 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--hush-bg)]`}
        >
          {!workspaceProject && !isProcessing ? (
            <div className="hush-scroll flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10">
              <div className="w-full max-w-[760px] space-y-6">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="hush-tile-glow flex h-14 w-14 items-center justify-center rounded-2xl bg-white">
                    <HushMascot size={40} mood="idle" trackPointer />
                  </div>
                  <h2 className="font-display text-2xl font-medium tracking-tight text-balance">
                    Hush Code Workspace
                  </h2>
                  <p className="max-w-[52ch] text-sm text-[var(--hush-muted)]">
                    Describe what you want to build. HUSH can plan the task, create and update project files, run commands, and show a live preview.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {STARTER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() =>
                        onSendPrompt(tpl.prompt, { serviceRoleOverride: tpl.role })
                      }
                      className="flex min-h-[76px] flex-col items-start justify-center gap-1 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-4 py-3 text-left transition-colors hover:border-[var(--hush-accent)]/70 hover:bg-[var(--hush-card2)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
                    >
                      <span className="font-display text-sm font-semibold text-[var(--hush-ink)]">
                        {tpl.title}
                      </span>
                      <span className="text-xs text-[var(--hush-muted)]">
                        {tpl.subtitle}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* Code Explorer + Source Pane */}
              {showCodePane && workspaceProject && (
                <div
                  className={`flex min-h-0 flex-col bg-[var(--hush-card2)] text-slate-100 ${
                    viewMode === 'split'
                      ? 'w-1/2 border-r border-[var(--hush-line)]'
                      : 'w-full'
                  }`}
                >
                  {/* File Tabs */}
                  <div
                    role="tablist"
                    aria-label="Workspace files"
                    className="hush-scroll flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    {workspaceProject.files.map((file) => {
                      const active = selectedFile?.id === file.id;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveFileId(file.id)}
                          className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-mono text-xs whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-[var(--hush-accent)] text-white'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span>{file.path}</span>
                          {!file.isClosed && (
                            <Loader2 className="h-3 w-3 animate-spin opacity-80" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Editable source workspace */}
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {selectedFile ? (
                      <>
                        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-3 py-1.5">
                          <span className="text-[11px] text-slate-400">Editing {selectedFile.path}</span>
                          <button
                            type="button"
                            onClick={handleSendWorkspacePrompt}
                            disabled={!inputText.trim() || isProcessing}
                            className="rounded-lg bg-[var(--hush-accent)] px-2.5 py-1.5 text-[11px] font-semibold text-white disabled:opacity-40"
                          >
                            Ask agent to apply changes
                          </button>
                        </div>
                        <textarea
                          aria-label={`Edit ${selectedFile.path}`}
                          spellCheck={false}
                          value={fileDrafts[selectedFile.id] ?? selectedFile.code}
                          onChange={(event) => setFileDrafts((current) => ({ ...current, [selectedFile.id]: event.target.value }))}
                          className="hush-scroll min-h-0 flex-1 resize-none overflow-auto bg-transparent p-4 font-mono text-[12.5px] leading-relaxed text-slate-100 outline-none selection:bg-[var(--hush-accent)]/30"
                        />
                        <div className="flex h-44 shrink-0 flex-col border-t border-white/10 bg-[var(--hush-bg)]">
                          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
                            <Terminal className="h-3.5 w-3.5 text-[var(--hush-accent-soft)]" />
                            <span className="text-[11px] font-semibold text-slate-200">Terminal</span>
                            <span className="text-[10px] text-slate-500">Isolated runner</span>
                            <span className="flex-1" />
                            {terminalRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                          </div>
                          <pre aria-live="polite" className="hush-scroll min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-300">{terminalOutput}</pre>
                          {terminalError && <p role="alert" className="px-3 pb-1 text-[10px] text-rose-400">{terminalError}</p>}
                          <div className="flex shrink-0 items-center gap-2 border-t border-white/10 p-2">
                            <span className="font-mono text-xs text-emerald-400">$</span>
                            <input aria-label="Terminal command" value={terminalCommand} onChange={(event) => setTerminalCommand(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void handleRunTerminalCommand(); }} placeholder="npm test" className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-slate-100 outline-none placeholder:text-slate-600" />
                            <button type="button" onClick={() => void handleRunTerminalCommand()} disabled={terminalRunning || !terminalCommand.trim()} className="inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--hush-accent)] px-2.5 text-[10px] font-semibold text-white disabled:opacity-40"><Play className="h-3 w-3" />Run</button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="p-4 text-xs text-slate-400">Waiting for source files…</p>
                    )}
                  </div>
                </div>
              )}

              {/* Live Preview Pane */}
              {showPreviewPane && (
                <div
                  className={`flex min-h-0 flex-col ${
                    viewMode === 'split' ? 'w-1/2' : 'w-full'
                  }`}
                >
                  {renderPreviewSurface(false)}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {shareUrl && (
        <div role="dialog" aria-modal="true" aria-label="Share live preview" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-5 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--hush-accent)]/15 text-[var(--hush-accent-soft)]"><QrCode className="h-5 w-5" /></div>
            <h2 className="font-display text-base font-semibold text-[var(--hush-ink)]">Preview on your phone</h2>
            <p className="mt-1 text-xs text-[var(--hush-muted)]">Scan this QR code on another device. This share link expires in 1 hour.</p>
            <div className="mx-auto my-4 flex h-52 w-52 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-white p-2">
              <img className="h-full w-full" alt="QR code for the live preview" src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=4&data=${encodeURIComponent(shareUrl)}`} />
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-2">
              <span className="min-w-0 flex-1 truncate text-left text-[11px] text-[var(--hush-muted)]">{shareUrl}</span>
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(shareUrl); }} className="rounded-lg bg-[var(--hush-accent)] px-3 py-2 text-xs font-semibold text-white">Copy link</button>
            </div>
            <button type="button" onClick={() => setShareUrl('')} className="mt-3 min-h-9 w-full rounded-xl border border-[var(--hush-line)] text-xs font-medium text-[var(--hush-ink)]">Close</button>
          </div>
        </div>
      )}
      {shareError && (
        <div role="alert" className="fixed bottom-4 right-4 z-[70] max-w-sm rounded-xl border border-rose-500/30 bg-[var(--hush-card)] px-4 py-3 text-xs text-rose-400 shadow-xl">
          {shareError}
          <button type="button" onClick={() => setShareError('')} className="ml-3 underline">Dismiss</button>
        </div>
      )}

      {/* Fullscreen Live Preview Dialog */}
      {fullscreen && activePreviewBundle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen workspace preview: ${workspaceProject?.title ?? 'Live Preview'}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
        >
          <div className="flex h-[92vh] w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-[var(--hush-ink)]">
                  {workspaceProject?.title ?? 'Live Preview'}
                </h2>
                <p className="text-xs text-[var(--hush-muted)]">
                  {workspaceProject?.kind === 'system'
                    ? 'Interactive system workspace'
                    : 'Interactive web workspace'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="flex items-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-0.5">
                  <button
                    type="button"
                    aria-label="Fullscreen desktop viewport"
                    aria-pressed={viewport === 'desktop'}
                    onClick={() => setViewport('desktop')}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                      viewport === 'desktop'
                        ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                        : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Fullscreen mobile viewport"
                    aria-pressed={viewport === 'mobile'}
                    onClick={() => setViewport('mobile')}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                      viewport === 'mobile'
                        ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                        : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Mobile</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-3 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download HTML</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  aria-label="Close fullscreen preview"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] text-[var(--hush-ink)] hover:opacity-90"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {renderPreviewSurface(true)}
          </div>
        </div>
      )}
    </div>
  );
};
