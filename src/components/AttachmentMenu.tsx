import React from 'react';
import { Pencil, Sparkles, Upload } from 'lucide-react';

interface AttachmentMenuProps {
  open: boolean;
  onUploadClick: () => void;
  onSketchClick: () => void;
  onPromptStarterClick: () => void;
}

export const AttachmentMenu: React.FC<AttachmentMenuProps> = ({
  open,
  onUploadClick,
  onSketchClick,
  onPromptStarterClick,
}) => {
  if (!open) return null;

  return (
    <div
      role="menu"
      aria-label="Attachment options"
      className="absolute bottom-full left-0 z-30 mb-3 w-64 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-2 shadow-2xl"
    >
      <button
        type="button"
        role="menuitem"
        onClick={onUploadClick}
        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)]"
      >
        <Upload className="h-[18px] w-[18px] text-[var(--hush-muted)]" />
        <span>Upload from device</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={onSketchClick}
        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)]"
      >
        <Pencil className="h-[18px] w-[18px] text-[var(--hush-muted)]" />
        <span>Draw a sketch</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={onPromptStarterClick}
        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)]"
      >
        <Sparkles className="h-[18px] w-[18px] text-[var(--hush-muted)]" />
        <span>Try guided dashboard brief</span>
      </button>
    </div>
  );
};
