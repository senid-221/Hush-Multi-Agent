import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  extractWorkspaceProject,
  parseMarkdownBlocks,
} from '../utils/codespace';
import { extractWebPreviewBundle } from '../utils/previewBuilder';
import { WebPreviewCard } from './WebPreviewCard';
import { WorkspaceArtifactCard } from './WorkspaceArtifactCard';

interface FormattedMessageProps {
  text: string;
  messageId?: string;
  isStreaming?: boolean;
  isInCodespace?: boolean;
  isActiveWorkspaceMessage?: boolean;
  onOpenCodespace?: (messageId: string) => void;
}

function renderInlineSegments(line: string, keyPrefix: string): React.ReactNode[] {
  // Split on **bold**, `inline code`, or https:// URLs safely without dangerouslySetInnerHTML
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`\n]+`|https?:\/\/[^\s)<>]+)/g;
  const parts = line.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-[var(--hush-ink)]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded-md border border-[var(--hush-line)] bg-[var(--hush-card2)] px-1.5 py-0.5 font-mono text-[13px] text-[var(--hush-accent-soft)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\//.test(part)) {
      const cleanUrl = part.replace(/[.,;:!?]+$/, '');
      const trailing = part.slice(cleanUrl.length);
      return (
        <React.Fragment key={`${keyPrefix}-u-${idx}`}>
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--hush-accent-soft)] underline underline-offset-2 hover:opacity-85"
          >
            {cleanUrl}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

const CodeBlockCard: React.FC<{
  language: string;
  code: string;
  streamingPreview?: boolean;
}> = ({ language, code, streamingPreview = false }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="my-2 overflow-hidden rounded-2xl border border-[var(--hush-line)] bg-[#0b0e14] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-3.5 py-2 text-[11px]">
        <span className="font-mono font-semibold uppercase tracking-wider text-slate-300">
          {streamingPreview ? `${language || 'html'} · Building live preview…` : language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language || 'code'} snippet`}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="hush-scroll overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const FormattedMessage: React.FC<FormattedMessageProps> = ({
  text,
  messageId = 'msg',
  isStreaming = false,
  isInCodespace = false,
  isActiveWorkspaceMessage = false,
  onOpenCodespace,
}) => {
  const { blocks, previewBundle, workspaceProject } = useMemo(() => {
    const parsed = parseMarkdownBlocks(text);
    return {
      blocks: parsed.blocks,
      previewBundle: extractWebPreviewBundle(parsed.codeBlocks),
      workspaceProject: extractWorkspaceProject({
        messageId,
        text,
        isStreaming,
      }),
    };
  }, [text, messageId, isStreaming]);

  return (
    <div className="space-y-1.5 leading-relaxed">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          if (workspaceProject && onOpenCodespace) {
            const firstConsumed = workspaceProject.consumedIndexes[0];
            if (block.codeIndex === firstConsumed) {
              return (
                <WorkspaceArtifactCard
                  key={`ws-${bIdx}`}
                  project={workspaceProject}
                  compact={isInCodespace}
                  isActiveInWorkspace={isActiveWorkspaceMessage}
                  onOpenCodespace={onOpenCodespace}
                />
              );
            }
            if (workspaceProject.consumedIndexes.includes(block.codeIndex)) {
              return null;
            }
          }

          if (previewBundle && !onOpenCodespace) {
            const primaryIdx = previewBundle.consumedIndexes[0];
            if (block.codeIndex === primaryIdx) {
              return <WebPreviewCard key={`pv-${bIdx}`} bundle={previewBundle} />;
            }
            if (previewBundle.consumedIndexes.includes(block.codeIndex)) {
              return null;
            }
          }

          const isHtmlStreaming =
            !block.isClosed &&
            ['html', 'htm', 'xhtml'].includes(block.language.trim().toLowerCase());

          return (
            <CodeBlockCard
              key={`cb-${bIdx}`}
              language={block.language}
              code={block.code}
              streamingPreview={isHtmlStreaming}
            />
          );
        }

        return (
          <React.Fragment key={`tb-${bIdx}`}>
            {block.lines.map((rawLine, idx) => {
              const trimmed = rawLine.trim();
              if (!trimmed) {
                return <div key={`sp-${bIdx}-${idx}`} className="h-1.5" aria-hidden="true" />;
              }

              const headingMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
              if (headingMatch) {
                return (
                  <p
                    key={`hd-${bIdx}-${idx}`}
                    className="pt-1 font-display text-[15.5px] font-semibold text-[var(--hush-ink)]"
                  >
                    {renderInlineSegments(headingMatch[1], `hd-${bIdx}-${idx}`)}
                  </p>
                );
              }

              return (
                <p key={`ln-${bIdx}-${idx}`} className="m-0">
                  {renderInlineSegments(rawLine, `ln-${bIdx}-${idx}`)}
                </p>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
