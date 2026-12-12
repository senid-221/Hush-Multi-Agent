import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface LegalModalProps {
  topic: 'terms' | 'privacy' | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ topic, onClose }) => {
  if (!topic) return null;

  const isPrivacy = topic === 'privacy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPrivacy ? 'Privacy Policy' : 'Terms of Use'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-6 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--hush-accent)]" />
            <h2 className="font-display text-lg font-medium text-[var(--hush-ink)]">
              {isPrivacy ? 'Privacy Policy' : 'Terms of Use'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--hush-muted)] hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-[var(--hush-muted)]">
          {isPrivacy ? (
            <>
              <p>
                Hush keeps your conversation history, preferences, and privacy blur settings stored locally in your browser on this device.
              </p>
              <p>
                Messages you send are transmitted securely to generate replies and are not stored in a shared public database. You can erase all local chat history at any time from the sidebar.
              </p>
            </>
          ) : (
            <>
              <p>
                Hush is a private conversational workspace designed for clarity and calm focus. Use responses thoughtfully and verify critical facts before acting on them.
              </p>
              <p>
                All local workspace data remains under your control on this device and can be cleared in two clicks whenever you choose.
              </p>
            </>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-[var(--hush-accent)] px-5 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
