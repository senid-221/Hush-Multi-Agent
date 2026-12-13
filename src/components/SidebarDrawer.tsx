import React, { useEffect, useState } from 'react';
import {
  Code2,
  FileText,
  CreditCard,
  ShieldCheck,
  GraduationCap,
  MessageSquare,
  Moon,
  SquarePen,
  Sun,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import type { ChatSession, ThemeMode } from '../utils/chatLogic';
import { HushMascot } from './HushMascot';
import type { WorkspaceTab } from './WorkspaceHubModal';

interface SidebarDrawerProps {
  open: boolean;
  onClose: () => void;
  chats: ChatSession[];
  activeId: string | null;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onNewChat: () => void;
  veil: boolean;
  onToggleVeil: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onDeleteAll: () => void;
  onOpenStudio?: (tab: WorkspaceTab) => void;
  onOpenCodespace?: () => void;
  onOpenBilling?: () => void;
  onOpenAdmin?: () => void;
  userLabel?: string | null;
}

export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  open,
  onClose,
  chats,
  activeId,
  onSelectChat,
  onDeleteChat,
  onNewChat,
  veil,
  onToggleVeil,
  theme,
  onToggleTheme,
  onDeleteAll,
  onOpenStudio,
  onOpenCodespace,
  onOpenBilling,
  onOpenAdmin,
  userLabel,
}) => {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);

  useEffect(() => {
    if (!open) {
      setArmed(false);
    }
  }, [open]);

  const handleWipeClick = () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    onDeleteAll();
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] transition-opacity lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Chats"
        aria-hidden={false}
        className={`hush-sidebar fixed inset-y-0 left-0 z-40 flex w-[min(330px,88vw)] lg:w-[248px] flex-col border-r border-[var(--hush-line)] bg-[var(--hush-drawer)] px-3.5 py-4 transition-all duration-200 ease-out lg:visible lg:translate-x-0 lg:pointer-events-auto ${
          open
            ? 'visible translate-x-0'
            : 'invisible -translate-x-full pointer-events-none'
        }`}
      >
        <div className="hush-sidebar-brand flex items-center justify-between px-1.5 pb-3.5">
          <div className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight">
            <HushMascot size={28} mood="idle" />
            <span>Hush</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chats"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--hush-muted)] transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="hush-new-chat flex min-h-[46px] w-full items-center gap-2.5 rounded-xl bg-[var(--hush-btn)] px-3.5 py-2.5 text-sm font-medium text-[var(--hush-ink)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
        >
          <SquarePen className="h-[18px] w-[18px]" />
          <span>New chat</span>
        </button>

        {onOpenStudio && (
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => onOpenStudio('learning')}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-2 text-xs font-medium text-[var(--hush-ink)] hover:border-[var(--hush-accent)]/60"
            >
              <GraduationCap className="h-3.5 w-3.5 text-[var(--hush-accent-soft)]" />
              <span>Courses</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio('practice')}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-2 text-xs font-medium text-[var(--hush-ink)] hover:border-[var(--hush-accent)]/60"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[var(--hush-accent-soft)]" />
              <span>Practice</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio('documents')}
              className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-2 text-xs font-medium text-[var(--hush-ink)] hover:border-[var(--hush-accent)]/60"
            >
              <FileText className="h-3.5 w-3.5 text-[var(--hush-accent-soft)]" />
              <span>PDFs</span>
            </button>
          </div>
        )}

        {onOpenCodespace && (
          <button
            type="button"
            onClick={onOpenCodespace}
            className="mt-1.5 flex min-h-[38px] w-full items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-1.5 text-xs font-medium text-[var(--hush-ink)] whitespace-nowrap transition-colors hover:border-[var(--hush-accent)]/60"
          >
            <span className="flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-[var(--hush-accent-soft)]" />
              <span>Code Workspace</span>
            </span>
            <span className="font-mono text-[11px] text-[var(--hush-muted)]">/codespace</span>
          </button>
        )}

        <nav
          aria-label="Recent chats"
          className="hush-sidebar-list hush-scroll my-3 flex-1 space-y-1 overflow-y-auto pr-1"
        >
          {chats.length === 0 ? (
            <p className="px-3 py-2 text-sm text-[var(--hush-muted)]">No chats yet.</p>
          ) : (
            chats.map((chat) => {
              const isCurrent = chat.id === activeId;
              return (
                <div
                  key={chat.id}
                  className={`hush-chat-item group flex items-center gap-1 rounded-xl transition-colors ${
                    isCurrent
                      ? 'bg-[var(--hush-btn)] shadow-[inset_3px_0_0_var(--hush-accent)]'
                      : 'hover:bg-[var(--hush-btn)]/70'
                  }`}
                >
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => onSelectChat(chat.id)}
                    className="min-h-[42px] flex-1 truncate px-3 py-2 text-left text-[15px] text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
                  >
                    <span className="hush-veil-target">{chat.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete chat '${chat.title}'`}
                    onClick={() => onDeleteChat(chat.id)}
                    className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--hush-muted)] opacity-0 transition-opacity hover:bg-[var(--hush-card)] hover:text-rose-400 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </nav>

        <div className="space-y-2 border-t border-[var(--hush-line)] pt-3">
          {onOpenAdmin && (
            <button type="button" onClick={onOpenAdmin} className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-2 text-xs font-medium text-[var(--hush-ink)] hover:border-[var(--hush-accent)]/60">
              <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--hush-accent-soft)]" /> Admin control center</span>
              <span className="text-[11px] text-[var(--hush-muted)]">Admin</span>
            </button>
          )}
          {onOpenBilling && (
            <button
              type="button"
              onClick={onOpenBilling}
              className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-2 text-xs font-medium text-[var(--hush-ink)] transition-colors hover:border-[var(--hush-accent)]/60"
            >
              <span className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-[var(--hush-accent-soft)]" /> Plans & token usage</span>
              <span className="text-[11px] text-[var(--hush-muted)]">Billing</span>
            </button>
          )}
          {onOpenStudio && (
            <button
              type="button"
              onClick={() => onOpenStudio('account')}
              className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-2 text-xs font-medium text-[var(--hush-ink)] transition-colors hover:border-[var(--hush-accent)]/60"
            >
              <span className="flex items-center gap-2 truncate">
                <UserCircle2 className="h-4 w-4 shrink-0 text-[var(--hush-accent-soft)]" />
                <span className="truncate">
                  {userLabel || 'Sign in & Sync Profile'}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-[var(--hush-muted)]">
                Studio
              </span>
            </button>
          )}

          <div className="flex items-center justify-between px-2 py-1 text-sm">
            <span>Blur chat text</span>
            <button
              type="button"
              role="switch"
              aria-checked={veil}
              aria-label="Blur chat text"
              onClick={onToggleVeil}
              className={`relative h-6 w-11 rounded-full border border-[var(--hush-line)] bg-[var(--hush-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]`}
            >
              <span
                className={`absolute top-[3px] left-[3px] h-4 w-4 rounded-full transition-transform duration-150 ${
                  veil
                    ? 'translate-x-[18px] bg-[var(--hush-accent)]'
                    : 'translate-x-0 bg-[var(--hush-muted)]'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between px-2 py-1 text-sm">
            <span>Appearance</span>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--hush-btn)] px-3 py-1 text-xs font-medium text-[var(--hush-ink)] transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
            >
              {theme === 'dark' ? (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Light</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={chats.length === 0}
            onClick={handleWipeClick}
            className={`w-full px-2 py-2 text-left text-sm underline underline-offset-4 transition-colors disabled:opacity-40 ${
              armed ? 'font-medium text-rose-400' : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            {armed ? 'Click again to delete everything' : 'Delete all chats'}
          </button>
        </div>
      </aside>
    </>
  );
};
