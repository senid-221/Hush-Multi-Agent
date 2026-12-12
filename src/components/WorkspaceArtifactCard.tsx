import React from 'react';
import { ArrowUpRight, Code2, Globe, LayoutDashboard } from 'lucide-react';
import type { WorkspaceProject } from '../utils/codespace';

interface WorkspaceArtifactCardProps {
  project: WorkspaceProject;
  isActiveInWorkspace?: boolean;
  compact?: boolean;
  onOpenCodespace: (messageId: string) => void;
}

export const WorkspaceArtifactCard: React.FC<WorkspaceArtifactCardProps> = ({
  project,
  isActiveInWorkspace = false,
  compact = false,
  onOpenCodespace,
}) => {
  const totalLines = project.files.reduce((sum, f) => sum + f.lineCount, 0);
  const KindIcon =
    project.kind === 'system'
      ? LayoutDashboard
      : project.kind === 'website'
        ? Globe
        : Code2;

  const kindLabel =
    project.kind === 'system'
      ? 'Interactive system workspace'
      : project.kind === 'website'
        ? 'Interactive web workspace'
        : 'Code workspace';

  return (
    <div
      data-testid="workspace-artifact-card"
      className={`my-2.5 flex flex-col gap-2.5 rounded-2xl border transition-colors ${
        isActiveInWorkspace
          ? 'border-[var(--hush-accent)]/70 bg-[var(--hush-card2)]'
          : 'border-[var(--hush-line)] bg-[var(--hush-card)]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] text-[var(--hush-accent-soft)]">
            <KindIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-[var(--hush-ink)]">
              {project.title}
            </p>
            <p className="truncate text-xs text-[var(--hush-muted)]">
              <span>{kindLabel}</span>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">
                {project.files.length} {project.files.length === 1 ? 'file' : 'files'}
              </span>
              {totalLines > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{totalLines} lines</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenCodespace(project.messageId)}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--hush-accent)] px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
        >
          <span>
            {isActiveInWorkspace
              ? 'Active in Workspace'
              : project.isStreaming
                ? 'View Live Build'
                : 'Open Code Workspace'}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {!compact && project.files.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--hush-line)] pt-2 font-mono text-[11.5px] text-[var(--hush-muted)]">
          {project.files.slice(0, 6).map((file, idx) => (
            <React.Fragment key={file.id}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span className="truncate max-w-[180px] text-[var(--hush-ink)]/85">
                {file.path}
              </span>
            </React.Fragment>
          ))}
          {project.files.length > 6 && (
            <span>+{project.files.length - 6} more</span>
          )}
        </div>
      )}
    </div>
  );
};
