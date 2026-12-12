import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react';
import {
  slugifyPreviewFilename,
  type WebPreviewBundle,
} from '../utils/previewBuilder';

interface WebPreviewCardProps {
  bundle: WebPreviewBundle;
}

export const WebPreviewCard: React.FC<WebPreviewCardProps> = ({ bundle }) => {
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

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

  const handleCopy = () => {
    navigator.clipboard?.writeText(bundle.htmlCode).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    const blob = new Blob([bundle.htmlCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = slugifyPreviewFilename(bundle.title);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderViewportFrame = (isExpanded: boolean) => (
    <div
      className={`flex w-full justify-center overflow-auto bg-[#0b0e14] ${
        viewport === 'mobile' ? 'p-4' : ''
      } ${isExpanded ? 'min-h-0 flex-1' : 'h-[460px]'}`}
    >
      <iframe
        title={bundle.title}
        srcDoc={bundle.srcDoc}
        sandbox="allow-scripts allow-forms"
        referrerPolicy="no-referrer"
        className={`h-full border-0 bg-white transition-all duration-200 ${
          viewport === 'mobile'
            ? 'w-[390px] max-w-full rounded-xl shadow-lg'
            : 'w-full'
        }`}
      />
    </div>
  );

  return (
    <>
      <section
        data-testid="web-preview-card"
        aria-label={`Live preview: ${bundle.title}`}
        className="my-3 overflow-hidden rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)]"
      >
        {/* Toolbar Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-[var(--hush-ink)]">
              {bundle.title}
            </p>
            <p className="truncate text-xs text-[var(--hush-muted)]">
              {bundle.kind === 'system' ? 'Interactive system preview' : 'Interactive web preview'}
              {' · '}
              <span className="tabular-nums">{bundle.lineCount} lines</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Preview / Code Switcher */}
            <div
              role="tablist"
              aria-label="Preview view mode"
              className="flex items-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-0.5"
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
            </div>

            {viewMode === 'preview' && (
              <div
                aria-label="Viewport size"
                className="hidden sm:flex items-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-0.5"
              >
                <button
                  type="button"
                  aria-label="Desktop preview"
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
                  aria-label="Mobile preview"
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

            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy HTML source"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap transition-colors hover:opacity-90"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              aria-label="Download HTML file"
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] px-2.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap transition-colors hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>

            {viewMode === 'preview' && (
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label="Expand live preview"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-btn)] text-[var(--hush-ink)] transition-colors hover:opacity-90"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        {viewMode === 'preview' ? (
          renderViewportFrame(false)
        ) : (
          <pre className="hush-scroll max-h-[460px] overflow-auto bg-[#0b0e14] p-4 font-mono text-[12.5px] leading-relaxed text-slate-100">
            <code>{bundle.htmlCode}</code>
          </pre>
        )}
      </section>

      {/* Fullscreen Preview Modal */}
      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen preview: ${bundle.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
        >
          <div className="flex h-[90vh] w-full max-w-[1360px] flex-col overflow-hidden rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-semibold text-[var(--hush-ink)]">
                  {bundle.title}
                </h2>
                <p className="text-xs text-[var(--hush-muted)]">
                  {bundle.kind === 'system'
                    ? 'Interactive system preview'
                    : 'Interactive web preview'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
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
                  aria-label="Download HTML file from fullscreen"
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

            {renderViewportFrame(true)}
          </div>
        </div>
      )}
    </>
  );
};
