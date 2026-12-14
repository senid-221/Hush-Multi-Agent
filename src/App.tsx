import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type HushUser as User, auth, getAuthHeaders, isGoogleOAuthConfigured } from './auth';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  Mic,
  MicOff,
  PanelLeft,
  Pencil,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Square,
  SquarePen,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LayoutGroup, MotionConfig, motion } from 'motion/react';
import { LiveActionTrail, SourcesList, TaskCardsList } from './components/ActionProgressList';
import { AttachmentMenu } from './components/AttachmentMenu';
import { FormattedMessage } from './components/FormattedMessage';
import { HushMascot } from './components/HushMascot';
import { QuestionCard } from './components/QuestionCard';
import { SidebarDrawer } from './components/SidebarDrawer';
import { ModelPopover, ToolsPopover } from './components/ToolsPopover';
import {
  CODESPACE_PATH,
  findLatestWorkspaceInChat,
  isCodespaceRoute,
  shouldAutoOpenCodespace,
} from './utils/codespace';
import {
  bootstrapUserProfile,
  syncConversationMessage,
  type UserProfileRecord,
} from './services/workspaceSync';
import type { AgentMotionState } from './utils/mascotMotion';
import {
  STORAGE_KEY,
  completeAllActions,
  createChatSession,
  createQuestionCard,
  deserializeState,
  formatClarificationSummary,
  getThreadMascotSlot,
  selectQuestionOption,
  stepQuestionCard,
  truncateMessagesForEdit,
  truncateMessagesForRegenerate,
  upsertActionStep,
  validateAttachmentFile,
  type ActionStep,
  type AttachmentItem,
  type ChatMessage,
  type ChatSession,
  type GroundingSource,
  type ModelChoice,
  type PersistedState,
  type QuestionItem,
  type ToolSettings,
} from './utils/chatLogic';
import {
  SERVICE_ROLES,
  classifyPromptMode,
  type HushServiceRole,
  type PromptInteractionMode,
  type ResponseDeliveryMode,
  type TaskSummaryCard,
} from './utils/hushServices';

const CodespaceView = React.lazy(() => import('./components/CodespaceView').then((module) => ({ default: module.CodespaceView })));
const LegalModal = React.lazy(() => import('./components/LegalModal').then((module) => ({ default: module.LegalModal })));
const BillingPlansModal = React.lazy(() => import('./components/BillingPlansModal').then((module) => ({ default: module.BillingPlansModal })));
const AdminDashboard = React.lazy(() => import('./components/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const SketchModal = React.lazy(() => import('./components/SketchModal').then((module) => ({ default: module.SketchModal })));
const WorkspaceHubModal = React.lazy(() => import('./components/WorkspaceHubModal').then((module) => ({ default: module.WorkspaceHubModal })));
type WorkspaceTab = import('./components/WorkspaceHubModal').WorkspaceTab;

const LazySurfaceFallback = () => (
  <div className="flex min-h-24 items-center justify-center text-xs text-[var(--hush-muted)]" role="status">
    Loading workspace…
  </div>
);

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionResultEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => {
    if (typeof window === 'undefined') return deserializeState(null);
    return deserializeState(window.localStorage.getItem(STORAGE_KEY));
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(() => typeof window !== 'undefined' && window.location.pathname === '/admin');
  const [inputText, setInputText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentItem[]>([]);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [processingChatId, setProcessingChatId] = useState<string | null>(null);
  const [justFinishedChatId, setJustFinishedChatId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [pendingActions, setPendingActions] = useState<ActionStep[]>([]);
  const [pendingTaskCards, setPendingTaskCards] = useState<TaskSummaryCard[]>([]);
  const [pendingSources, setPendingSources] = useState<GroundingSource[]>([]);
  const [pendingInteractionMode, setPendingInteractionMode] =
    useState<PromptInteractionMode>('conversation');

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [sketchModalOpen, setSketchModalOpen] = useState(false);
  const [legalTopic, setLegalTopic] = useState<'terms' | 'privacy' | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [agentState, setAgentState] = useState<AgentMotionState>('idle');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<WorkspaceTab>('learning');
  const [codespaceRouteActive, setCodespaceRouteActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isCodespaceRoute(window.location.pathname);
  });
  const [selectedWorkspaceMsgId, setSelectedWorkspaceMsgId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const composerAreaRef = useRef<HTMLDivElement | null>(null);
  const autoOpenedMsgIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isGoogleOAuthConfigured) return;
    const unsub = onAuthStateChanged(auth, async (user) => {
      setSessionUser(user);
      if (user?.emailVerified) {
        try {
          const prof = await bootstrapUserProfile(user);
          setUserProfile(prof);
        } catch {
          // handled silently if offline or cancelled
        }
      } else {
        setUserProfile(null);
      }
    });
    return unsub;
  }, []);

  // Keep theme-aware tokens in sync before applying published appearance settings.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    window.dispatchEvent(new Event('hush-theme-changed'));
  }, [state.theme]);

  useEffect(() => {
    let active = true;
    let appearanceSettings: Record<string, unknown> | null = null;
    const isHex = (value: unknown): value is string =>
      typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
    const luminance = (hex: string) => {
      const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
        .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const applyForCurrentTheme = () => {
      if (!appearanceSettings) return;
      const root = document.documentElement;
      const light = root.dataset.theme === 'light';
      const fallback = light
        ? { backgroundColor: '#f6f6f8', surfaceColor: '#ffffff', textColor: '#121214', mutedColor: '#64646d', borderColor: '#dcdce2' }
        : { backgroundColor: '#050505', surfaceColor: '#1a1a1a', textColor: '#f4f4f5', mutedColor: '#a1a1aa', borderColor: '#2c2c2e' };
      const setThemeColor = (key: keyof typeof fallback, variable: string, acceptable: (value: number) => boolean) => {
        const chosen = appearanceSettings?.[key];
        const safeColor = isHex(chosen) && acceptable(luminance(chosen)) ? chosen : fallback[key];
        root.style.setProperty(variable, safeColor);
      };
      setThemeColor('backgroundColor', '--hush-bg', (v) => light ? v >= 0.55 : v <= 0.35);
      setThemeColor('surfaceColor', '--hush-card', (v) => light ? v >= 0.55 : v <= 0.35);
      setThemeColor('textColor', '--hush-ink', (v) => light ? v <= 0.35 : v >= 0.65);
      setThemeColor('mutedColor', '--hush-muted', (v) => light ? v <= 0.32 : v >= 0.48);
      setThemeColor('borderColor', '--hush-line', (v) => light ? v >= 0.45 && v <= 0.9 : v >= 0.08 && v <= 0.55);
      if (isHex(appearanceSettings.accentColor)) {
        root.style.setProperty('--hush-accent', appearanceSettings.accentColor);
        root.style.setProperty('--hush-on-accent', luminance(appearanceSettings.accentColor) > 0.42 ? '#171717' : '#ffffff');
      }
      if (typeof appearanceSettings.fontFamily === 'string') root.style.setProperty('--hush-body', `${appearanceSettings.fontFamily}, system-ui, sans-serif`);
      if (typeof appearanceSettings.headingFontFamily === 'string') root.style.setProperty('--hush-head', `${appearanceSettings.headingFontFamily}, system-ui, sans-serif`);
      if (typeof appearanceSettings.baseFontSize === 'number' && appearanceSettings.baseFontSize >= 12 && appearanceSettings.baseFontSize <= 20) root.style.setProperty('--hush-font-size', `${appearanceSettings.baseFontSize}px`);
      if (typeof appearanceSettings.borderRadius === 'number' && appearanceSettings.borderRadius >= 4 && appearanceSettings.borderRadius <= 28) root.style.setProperty('--hush-radius', `${appearanceSettings.borderRadius}px`);
    };
    const applyAppearance = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      appearanceSettings = value as Record<string, unknown>;
      applyForCurrentTheme();
    };
    fetch('/api/appearance', { credentials: 'same-origin' }).then((response) => response.ok ? response.json() : null).then((data) => { if (active) applyAppearance(data?.settings); }).catch(() => undefined);
    const onAppearance = (event: Event) => applyAppearance((event as CustomEvent).detail);
    const onThemeChanged = () => applyForCurrentTheme();
    window.addEventListener('hush-appearance-updated', onAppearance);
    window.addEventListener('hush-theme-changed', onThemeChanged);
    return () => {
      active = false;
      window.removeEventListener('hush-appearance-updated', onAppearance);
      window.removeEventListener('hush-theme-changed', onThemeChanged);
    };
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // Close popovers on outside click or Escape
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (
        composerAreaRef.current &&
        !composerAreaRef.current.contains(e.target as Node)
      ) {
        setAttachMenuOpen(false);
        setToolsMenuOpen(false);
        setModelMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAttachMenuOpen(false);
        setToolsMenuOpen(false);
        setModelMenuOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Keep the private /admin route in sync with browser navigation.
  useEffect(() => {
    const syncAdminRoute = () => setAdminOpen(window.location.pathname === '/admin');
    window.addEventListener('popstate', syncAdminRoute);
    return () => window.removeEventListener('popstate', syncAdminRoute);
  }, []);

  useEffect(() => {
    if (!adminOpen || !sessionUser) return;
    if (sessionUser.roleId !== 'super_admin' && sessionUser.roleId !== 'admin') {
      window.history.replaceState({}, '', '/');
      setAdminOpen(false);
    }
  }, [adminOpen, sessionUser]);

  // Sync browser Back/Forward with /codespace route
  useEffect(() => {
    const onPopState = () => {
      setCodespaceRouteActive(isCodespaceRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateToCodespace = (messageId?: string) => {
    if (messageId) {
      setSelectedWorkspaceMsgId(messageId);
    }
    setCodespaceRouteActive(true);
    setDrawerOpen(false);
    if (typeof window !== 'undefined' && !isCodespaceRoute(window.location.pathname)) {
      window.history.pushState({ view: 'codespace' }, '', CODESPACE_PATH);
    }
  };

  const navigateToChat = () => {
    setCodespaceRouteActive(false);
    if (typeof window !== 'undefined' && isCodespaceRoute(window.location.pathname)) {
      window.history.pushState({ view: 'chat' }, '', '/');
    }
  };

  const activeChat: ChatSession | null = useMemo(() => {
    return state.chats.find((c) => c.id === state.activeId) ?? null;
  }, [state.chats, state.activeId]);

  const isProcessingActive =
    Boolean(activeChat) && processingChatId === activeChat?.id;

  const isHeroView =
    !activeChat ||
    (activeChat.messages.length === 0 && !isProcessingActive);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputText]);

  // Auto-scroll conversation when messages or live actions update
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [
    activeChat?.messages.length,
    activeChat?.card,
    isProcessingActive,
    pendingActions.length,
    pendingTaskCards.length,
  ]);

  const updateChat = (
    chatId: string,
    updater: (chat: ChatSession) => ChatSession
  ) => {
    setState((prev) => ({
      ...prev,
      chats: prev.chats.map((c) => (c.id === chatId ? updater(c) : c)),
    }));
  };

  const stopGeneration = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setProcessingChatId(null);
    setPendingActions([]);
    setPendingTaskCards([]);
    setPendingSources([]);
    setAgentState('idle');
  };

  const streamAssistantReply = async (
    chatId: string,
    messagesForApi: ChatMessage[],
    options?: {
      toolsOverride?: ToolSettings;
      serviceRoleOverride?: HushServiceRole;
      deliveryModeOverride?: ResponseDeliveryMode;
      isClarificationFollowup?: boolean;
    }
  ) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setProcessingChatId(chatId);
    setJustFinishedChatId(null);
    const activeRole = options?.serviceRoleOverride ?? state.serviceRole;
    const activeDelivery = options?.deliveryModeOverride ?? state.deliveryMode;
    const activeClarify =
      (Boolean((options?.toolsOverride ?? state.tools).clarifyQuestions) ||
        activeDelivery === 'clarify') &&
      !options?.isClarificationFollowup;
    const lastOutgoingUser = [...messagesForApi].reverse().find((m) => m.role === 'user');
    let currentInteractionMode: PromptInteractionMode = classifyPromptMode({
      text: lastOutgoingUser?.text ?? '',
      serviceRole: activeRole,
      deliveryMode: activeDelivery,
      clarifyQuestions: activeClarify,
      hasAttachments: Boolean(
        lastOutgoingUser?.attachments && lastOutgoingUser.attachments.length > 0
      ),
    });

    setPendingInteractionMode(currentInteractionMode);
    setAgentState(currentInteractionMode === 'task' ? 'thinking' : 'speaking');

    let actionsAccum: ActionStep[] =
      currentInteractionMode === 'task'
        ? [
            {
              id: 'act-init-thinking',
              step: 'thinking',
              label: "I'm thinking & analyzing your task...",
              status: 'active',
            },
          ]
        : [];
    let cardsAccum: TaskSummaryCard[] = [];
    let sourcesAccum: GroundingSource[] = [];
    let accumulatedBotText = '';
    let finalReasoning: string | undefined;
    let finalIsError = false;
    setPendingActions(actionsAccum);
    setPendingTaskCards([]);
    setPendingSources([]);

    const botMsgId = `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let botInserted = false;
    const promptForRouting = lastOutgoingUser?.text ?? '';

    const maybeAutoOpenCodespace = (isStillStreaming: boolean) => {
      if (autoOpenedMsgIdsRef.current.has(botMsgId)) return;
      if (
        shouldAutoOpenCodespace({
          text: accumulatedBotText,
          serviceRole: activeRole,
          promptText: promptForRouting,
          isStreaming: isStillStreaming,
        })
      ) {
        autoOpenedMsgIdsRef.current.add(botMsgId);
        navigateToCodespace(botMsgId);
      }
    };

    const appendOrUpdateBot = (patch: Partial<ChatMessage>, appendDelta?: string) => {
      if (appendDelta !== undefined) accumulatedBotText += appendDelta;
      if (patch.reasoning) finalReasoning = patch.reasoning;
      if (patch.isError) finalIsError = true;
      if (patch.text !== undefined && appendDelta === undefined) {
        accumulatedBotText = patch.text;
      }

      updateChat(chatId, (chat) => {
        if (!botInserted) {
          botInserted = true;
          const initialMsg: ChatMessage = {
            id: botMsgId,
            role: 'assistant',
            text: appendDelta ?? patch.text ?? '',
            interactionMode: patch.interactionMode ?? currentInteractionMode,
            reasoning: patch.reasoning,
            reasoningOpen: false,
            isError: patch.isError,
            actions:
              patch.actions ?? (currentInteractionMode === 'task' ? actionsAccum : undefined),
            taskCards: patch.taskCards ?? (cardsAccum.length > 0 ? cardsAccum : undefined),
            sources: patch.sources ?? (sourcesAccum.length > 0 ? sourcesAccum : undefined),
          };
          return {
            ...chat,
            messages: [...chat.messages, initialMsg],
            updatedAt: Date.now(),
          };
        }
        return {
          ...chat,
          messages: chat.messages.map((m) =>
            m.id === botMsgId
              ? {
                  ...m,
                  ...patch,
                  text: appendDelta !== undefined ? m.text + appendDelta : (patch.text ?? m.text),
                }
              : m
          ),
          updatedAt: Date.now(),
        };
      });
    };

    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          provider: state.model.includes(':') ? state.model.split(':', 2)[0] : undefined,
          model: state.model.includes(':') ? state.model.split(':', 2)[1] : state.model,
          serviceRole: options?.serviceRoleOverride ?? state.serviceRole,
          deliveryMode: options?.deliveryModeOverride ?? state.deliveryMode,
          tools: options?.toolsOverride ?? state.tools,
          isClarificationFollowup: options?.isClarificationFollowup ?? false,
          messages: messagesForApi.map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              id: a.id,
              name: a.name,
              kind: a.kind,
              mimeType: a.mimeType,
              dataUrl: a.dataUrl,
              textContent: a.textContent,
            })),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errData = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          errData?.message || 'Unable to reach Hush right now. Please try again.'
        );
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const lines = evt.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const rawJson = line.slice(6).trim();
            if (!rawJson) continue;
            const payload = JSON.parse(rawJson) as {
              type:
                | 'intent_mode'
                | 'agent_state'
                | 'action'
                | 'task_card'
                | 'sources'
                | 'delta'
                | 'reasoning'
                | 'questions'
                | 'done'
                | 'error';
              mode?: PromptInteractionMode;
              state?: AgentMotionState;
              step?: string;
              label?: string;
              card?: TaskSummaryCard;
              sources?: GroundingSource[];
              text?: string;
              questions?: QuestionItem[];
              message?: string;
            };

            if (payload.type === 'intent_mode' && payload.mode) {
              currentInteractionMode = payload.mode;
              setPendingInteractionMode(payload.mode);
              if (payload.mode === 'conversation') {
                actionsAccum = [];
                setPendingActions([]);
              }
              if (botInserted) {
                appendOrUpdateBot({
                  interactionMode: payload.mode,
                  actions: payload.mode === 'conversation' ? undefined : actionsAccum,
                });
              }
            } else if (payload.type === 'agent_state' && payload.state) {
              setAgentState(payload.state);
            } else if (
              payload.type === 'action' &&
              payload.step &&
              payload.label &&
              currentInteractionMode === 'task'
            ) {
              // Avoid duplicate initial "thinking" entry if server immediately sends thinking
              const lastAct = actionsAccum[actionsAccum.length - 1];
              if (
                actionsAccum.length === 1 &&
                lastAct?.step === payload.step &&
                lastAct?.label === payload.label
              ) {
                continue;
              }
              actionsAccum = upsertActionStep(actionsAccum, {
                step: payload.step,
                label: payload.label,
              });
              setPendingActions(actionsAccum);
              if (botInserted) {
                appendOrUpdateBot({ actions: actionsAccum });
              }
            } else if (payload.type === 'task_card' && payload.card) {
              cardsAccum = [...cardsAccum, payload.card];
              setPendingTaskCards(cardsAccum);
              if (botInserted) {
                appendOrUpdateBot({ taskCards: cardsAccum });
              }
            } else if (payload.type === 'sources' && payload.sources) {
              sourcesAccum = payload.sources;
              setPendingSources(sourcesAccum);
              if (botInserted) {
                appendOrUpdateBot({ sources: sourcesAccum });
              }
            } else if (payload.type === 'delta' && payload.text) {
              appendOrUpdateBot({}, payload.text);
              maybeAutoOpenCodespace(true);
            } else if (payload.type === 'reasoning' && payload.text) {
              appendOrUpdateBot({ reasoning: payload.text });
            } else if (payload.type === 'questions' && payload.questions) {
              const newCard = createQuestionCard(payload.questions);
              updateChat(chatId, (chat) => ({
                ...chat,
                card: newCard,
                updatedAt: Date.now(),
              }));
            } else if (payload.type === 'done') {
              actionsAccum = completeAllActions(actionsAccum);
              setPendingActions(actionsAccum);
              if (botInserted || cardsAccum.length > 0 || sourcesAccum.length > 0) {
                appendOrUpdateBot({
                  actions: actionsAccum.length > 0 ? actionsAccum : undefined,
                  taskCards: cardsAccum.length > 0 ? cardsAccum : undefined,
                  sources: sourcesAccum.length > 0 ? sourcesAccum : undefined,
                });
              }
              maybeAutoOpenCodespace(false);
            } else if (payload.type === 'error') {
              setAgentState('error');
              actionsAccum = completeAllActions(actionsAccum);
              appendOrUpdateBot({
                text:
                  payload.message ||
                  'Something went wrong while getting a reply. Try again.',
                isError: true,
                actions: actionsAccum,
              });
            }
          }
        }
      }

      if (!controller.signal.aborted) {
        actionsAccum = completeAllActions(actionsAccum);
        if (botInserted) {
          appendOrUpdateBot({ actions: actionsAccum });
        }
        setAgentState(finalIsError ? 'error' : 'success');
        setJustFinishedChatId(chatId);
        setTimeout(() => {
          setJustFinishedChatId((cur) => (cur === chatId ? null : cur));
          setAgentState('idle');
        }, 1600);

        if (sessionUser?.emailVerified && accumulatedBotText.trim()) {
          const existingChat = state.chats.find((c) => c.id === chatId);
          const targetChat: ChatSession = existingChat ?? {
            id: chatId,
            title: messagesForApi[0]?.text.slice(0, 36) || 'Chat',
            messages: messagesForApi,
            card: null,
            updatedAt: Date.now(),
          };
          const lastUser = [...messagesForApi].reverse().find((m) => m.role === 'user');
          if (lastUser) {
            void syncConversationMessage({
              chat: targetChat,
              serviceRole: options?.serviceRoleOverride ?? state.serviceRole,
              deliveryMode: options?.deliveryModeOverride ?? state.deliveryMode,
              message: lastUser,
            }).catch(() => undefined);
          }
          void syncConversationMessage({
            chat: targetChat,
            serviceRole: options?.serviceRoleOverride ?? state.serviceRole,
            deliveryMode: options?.deliveryModeOverride ?? state.deliveryMode,
            message: {
              id: botMsgId,
              role: 'assistant',
              text: accumulatedBotText,
              reasoning: finalReasoning,
              isError: finalIsError,
            },
          }).catch(() => undefined);
        }
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      setAgentState('error');
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Something went wrong while getting a reply. Try sending your message again.';
      actionsAccum = completeAllActions(actionsAccum);
      appendOrUpdateBot({
        text: errMsg,
        isError: true,
        actions: actionsAccum,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setProcessingChatId(null);
        setPendingActions([]);
        setPendingTaskCards([]);
        setPendingSources([]);
      }
    }
  };

  const handleSend = (
    overrideText?: string,
    options?: {
      toolsOverride?: ToolSettings;
      serviceRoleOverride?: HushServiceRole;
      deliveryModeOverride?: ResponseDeliveryMode;
      isClarificationFollowup?: boolean;
    }
  ) => {
    if (isProcessingActive) {
      if (overrideText === undefined) {
        stopGeneration();
        return;
      }
      stopGeneration();
    }

    const trimmed = (overrideText ?? inputText).trim();
    const attachmentsToSend = overrideText !== undefined ? [] : pendingAttachments;
    if (!trimmed && attachmentsToSend.length === 0) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
    };

    let targetChatId = activeChat?.id ?? null;
    let nextMessages: ChatMessage[] = [];

    if (!targetChatId) {
      const fresh = createChatSession(trimmed, attachmentsToSend.length > 0);
      fresh.messages = [userMsg];
      targetChatId = fresh.id;
      nextMessages = [userMsg];
      setState((prev) => ({
        ...prev,
        chats: [fresh, ...prev.chats],
        activeId: fresh.id,
      }));
    } else {
      const existing = state.chats.find((c) => c.id === targetChatId);
      nextMessages = [...(existing?.messages ?? []), userMsg];
      setState((prev) => ({
        ...prev,
        chats: prev.chats.map((c) =>
          c.id === targetChatId
            ? { ...c, messages: nextMessages, card: null, updatedAt: Date.now() }
            : c
        ),
      }));
    }

    if (overrideText === undefined) {
      setInputText('');
      setPendingAttachments([]);
    }
    setAttachMenuOpen(false);
    setToolsMenuOpen(false);
    setModelMenuOpen(false);
    setAttachmentNotice(null);

    void streamAssistantReply(targetChatId, nextMessages, options);
  };

  const handleNewChat = () => {
    stopGeneration();
    setState((prev) => ({ ...prev, activeId: null }));
    setSelectedWorkspaceMsgId(null);
    setInputText('');
    setPendingAttachments([]);
    setAttachmentNotice(null);
    setDrawerOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const handleEditUserMessage = (msgIndex: number) => {
    if (!activeChat || isProcessingActive) return;
    const { remaining, editedText, editedAttachments } = truncateMessagesForEdit(
      activeChat.messages,
      msgIndex
    );
    updateChat(activeChat.id, (c) => ({
      ...c,
      messages: remaining,
      card: null,
      updatedAt: Date.now(),
    }));
    setInputText(editedText);
    setPendingAttachments(editedAttachments);
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const handleRegenerate = (assistantIdx: number) => {
    if (!activeChat || isProcessingActive) return;
    const truncated = truncateMessagesForRegenerate(
      activeChat.messages,
      assistantIdx
    );
    updateChat(activeChat.id, (c) => ({
      ...c,
      messages: truncated,
      card: null,
      updatedAt: Date.now(),
    }));
    void streamAssistantReply(activeChat.id, truncated);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      setTimeout(() => {
        setCopiedMsgId((cur) => (cur === msg.id ? null : cur));
      }, 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleToggleReasoning = (msgId: string) => {
    if (!activeChat) return;
    updateChat(activeChat.id, (c) => ({
      ...c,
      messages: c.messages.map((m) =>
        m.id === msgId ? { ...m, reasoningOpen: !m.reasoningOpen } : m
      ),
    }));
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setAttachmentNotice(null);

    const added: AttachmentItem[] = [];
    for (const file of Array.from(files)) {
      const check = validateAttachmentFile(file);
      if (!check.ok) {
        setAttachmentNotice(check.error);
        continue;
      }
      if (check.kind === 'image') {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.readAsDataURL(file);
        });
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          kind: 'image',
          mimeType: file.type || 'image/png',
          sizeBytes: file.size,
          dataUrl,
        });
      } else {
        const textContent = await file.text();
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          kind: 'text',
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          textContent,
        });
      }
    }

    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 4));
    }
    e.target.value = '';
  };

  const handleToggleVoice = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setAgentState('idle');
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAttachmentNotice('Voice dictation is not supported in this browser.');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
      setAgentState('idle');
    };
    recognition.onend = () => {
      setIsListening(false);
      setAgentState('idle');
    };
    recognitionRef.current = recognition;
    setAttachmentNotice(null);
    setIsListening(true);
    setAgentState('listening');
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setAgentState('idle');
      setAttachmentNotice('Voice input could not start. Check microphone permissions.');
    }
  };

  const handleToggleReadAloud = async (msg: ChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      setAgentState('idle');
      return;
    }

    window.speechSynthesis.cancel();
    let bcp47 = 'en-US';
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/voice', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text.slice(0, 1500) }),
      });
      if (res.ok) {
        const profile = (await res.json()) as { bcp47?: string };
        if (profile.bcp47) bcp47 = profile.bcp47;
      }
    } catch {
      // fallback to en-US
    }

    const utterance = new SpeechSynthesisUtterance(
      msg.text.replace(/\*\*/g, '').slice(0, 1600)
    );
    utterance.lang = bcp47;
    utterance.onend = () => {
      setSpeakingMsgId(null);
      setAgentState('idle');
    };
    utterance.onerror = () => {
      setSpeakingMsgId(null);
      setAgentState('idle');
    };
    setSpeakingMsgId(msg.id);
    setAgentState('speaking');
    window.speechSynthesis.speak(utterance);
  };

  const handleCardStep = (delta: number) => {
    if (!activeChat?.card) return;
    const { card: nextCard, finished } = stepQuestionCard(activeChat.card, delta);
    if (!finished) {
      updateChat(activeChat.id, (c) => ({ ...c, card: nextCard }));
      return;
    }
    const summaryText = formatClarificationSummary(nextCard);
    updateChat(activeChat.id, (c) => ({ ...c, card: null }));
    handleSend(summaryText, { isClarificationFollowup: true });
  };

  const handleCardSkip = () => {
    if (!activeChat?.card) return;
    const cleared = {
      ...activeChat.card,
      selections: activeChat.card.selections.map((s, idx) =>
        idx === activeChat.card!.currentIndex ? null : s
      ),
    };
    const { card: nextCard, finished } = stepQuestionCard(cleared, 1);
    if (!finished) {
      updateChat(activeChat.id, (c) => ({ ...c, card: nextCard }));
      return;
    }
    const summaryText = formatClarificationSummary(nextCard);
    updateChat(activeChat.id, (c) => ({ ...c, card: null }));
    handleSend(summaryText, { isClarificationFollowup: true });
  };

  const lastAssistantIndex = useMemo(() => {
    if (!activeChat) return -1;
    let idx = -1;
    activeChat.messages.forEach((m, i) => {
      if (m.role === 'assistant') idx = i;
    });
    return idx;
  }, [activeChat]);

  const mascotSlot = useMemo(() => {
    if (!activeChat) {
      return { location: 'none' } as const;
    }
    return getThreadMascotSlot(
      activeChat.messages,
      isProcessingActive,
      Boolean(activeChat.card)
    );
  }, [activeChat, isProcessingActive]);

  const activeChatStreamingMsgId = useMemo(() => {
    if (!isProcessingActive || !activeChat) return null;
    const last = activeChat.messages[activeChat.messages.length - 1];
    return last?.role === 'assistant' ? last.id : null;
  }, [activeChat, isProcessingActive]);

  const activeWorkspaceProject = useMemo(
    () =>
      findLatestWorkspaceInChat(activeChat, {
        streamingMessageId: activeChatStreamingMsgId,
        preferredMessageId: selectedWorkspaceMsgId,
      }),
    [activeChat, activeChatStreamingMsgId, selectedWorkspaceMsgId]
  );

  const showSendButton =
    isProcessingActive ||
    inputText.trim().length > 0 ||
    pendingAttachments.length > 0;

  if (codespaceRouteActive) {
    return (
      <div
        className={`hush-app-shell relative flex h-full w-full overflow-hidden bg-[var(--hush-bg)] text-[var(--hush-ink)] ${
          state.veil ? 'hush-veiled' : ''
        }`}
      >
        <React.Suspense fallback={<LazySurfaceFallback />}>
        <CodespaceView
          project={activeWorkspaceProject}
          messages={activeChat?.messages ?? []}
          isProcessing={isProcessingActive}
          agentState={agentState}
          deliveryMode={state.deliveryMode}
          pendingInteractionMode={pendingInteractionMode}
          pendingActions={pendingActions}
          pendingTaskCards={pendingTaskCards}
          pendingSources={pendingSources}
          inputText={inputText}
          theme={state.theme}
          onToggleTheme={() =>
            setState((prev) => ({
              ...prev,
              theme: prev.theme === 'dark' ? 'light' : 'dark',
            }))
          }
          onChangeInputText={setInputText}
          onSendPrompt={(promptOverride, opts) => {
            if (opts?.serviceRoleOverride) {
              setState((prev) => ({
                ...prev,
                serviceRole: opts.serviceRoleOverride!,
              }));
            }
            handleSend(promptOverride, opts);
          }}
          onStopGeneration={stopGeneration}
          onSelectWorkspaceMessage={(msgId) => setSelectedWorkspaceMsgId(msgId)}
          onExitCodespace={navigateToChat}
          onNewWorkspaceChat={() => {
            stopGeneration();
            setState((prev) => ({ ...prev, activeId: null }));
            setSelectedWorkspaceMsgId(null);
            setInputText('');
          }}
        />
        </React.Suspense>
      </div>
    );
  }

  return (
    <div
      className={`hush-app-shell relative flex h-full w-full overflow-hidden bg-[var(--hush-bg)] text-[var(--hush-ink)] ${
        state.veil ? 'hush-veiled' : ''
      }`}
    >
      <SidebarDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chats={state.chats}
        activeId={state.activeId}
        onSelectChat={(id) => {
          stopGeneration();
          setState((prev) => ({ ...prev, activeId: id }));
          setDrawerOpen(false);
        }}
        onDeleteChat={(id) => {
          if (processingChatId === id) stopGeneration();
          setState((prev) => ({
            ...prev,
            chats: prev.chats.filter((c) => c.id !== id),
            activeId: prev.activeId === id ? null : prev.activeId,
          }));
        }}
        onNewChat={handleNewChat}
        veil={state.veil}
        onToggleVeil={() =>
          setState((prev) => ({ ...prev, veil: !prev.veil }))
        }
        theme={state.theme}
        onToggleTheme={() =>
          setState((prev) => ({
            ...prev,
            theme: prev.theme === 'dark' ? 'light' : 'dark',
          }))
        }
        onDeleteAll={() => {
          stopGeneration();
          setState((prev) => ({ ...prev, chats: [], activeId: null }));
          setDrawerOpen(false);
        }}
        onOpenStudio={(tab) => {
          setStudioTab(tab);
          setStudioOpen(true);
          setDrawerOpen(false);
        }}
        onOpenCodespace={() => navigateToCodespace()}
        onOpenBilling={() => { setBillingOpen(true); setDrawerOpen(false); }}
        userLabel={
          userProfile?.displayName ||
          sessionUser?.displayName ||
          sessionUser?.email ||
          null
        }
      />

      {/* Full-bleed atmospheric radial halftone glow on Hero view */}
      <div
        aria-hidden="true"
        className="hush-hero-glow pointer-events-none fixed inset-x-[-18vw] top-[20%] h-[52%] transition-opacity duration-500"
        style={{ opacity: isHeroView ? 'var(--hush-glow)' : 0 }}
      />

      <main className="hush-main relative z-10 ml-0 flex h-full min-w-0 w-full flex-col lg:ml-[248px] lg:mr-[280px] lg:w-[calc(100%-528px)]">
        {/* Compact Top Bar (<= 56px) */}
        <header className="hush-topbar flex h-[68px] shrink-0 items-center gap-2 px-3.5 sm:px-7">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open chats"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            <PanelLeft className="h-[21px] w-[21px]" />
          </button>

          {!isHeroView && (
            <button
              type="button"
              onClick={handleNewChat}
              aria-label="New chat"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
            >
              <SquarePen className="h-[20px] w-[20px]" />
            </button>
          )}

          <div className="flex-1" />

          {!isHeroView && (
            <button
              type="button"
              onClick={() =>
                setState((prev) => ({ ...prev, veil: !prev.veil }))
              }
              aria-label={state.veil ? 'Unblur chat text' : 'Blur chat text'}
              aria-pressed={state.veil}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--hush-muted)] transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
            >
              {state.veil ? (
                <EyeOff className="h-5 w-5 text-[var(--hush-accent)]" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => navigateToCodespace()}
            aria-label="Open Code Workspace"
            className="flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--hush-muted)] whitespace-nowrap transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            <Code2 className="h-[18px] w-[18px]" />
            <span className="hidden sm:inline">Codespace</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStudioTab('learning');
              setStudioOpen(true);
            }}
            aria-label="Open Training & Docs Studio"
            className="flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--hush-muted)] whitespace-nowrap transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
          >
            <GraduationCap className="h-[19px] w-[19px]" />
            <span className="hidden sm:inline">Studio</span>
          </button>
        </header>

        {/* Scrollable Content / Hero */}
        <div
          ref={scrollRef}
          className="hush-content hush-scroll min-h-0 flex-1 overflow-y-auto px-4 sm:px-8"
        >
          {isHeroView ? (
            <div className="flex min-h-full flex-col items-center justify-between py-3 text-center">
              <div className="my-auto flex w-full flex-col items-center gap-4 pt-3 sm:pt-6">
                <div className="hush-tile-glow flex h-14 w-14 items-center justify-center rounded-2xl bg-white">
                  <HushMascot
                    size={42}
                    mood={isListening ? 'processing' : 'idle'}
                    agentState={isListening ? 'listening' : 'idle'}
                    trackPointer
                  />
                </div>
                <h1 className="font-display text-[clamp(26px,4.5vw,34px)] leading-tight font-medium tracking-tight text-balance">
                  How can I help?
                </h1>
                <div className="mx-auto mt-3 w-full max-w-xl space-y-4">
                  <p className="text-sm leading-relaxed text-[var(--hush-muted)]">
                    Your AI workspace for ideas, answers, and building software.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToCodespace()}
                    className="mx-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--hush-accent)]/50 bg-gradient-to-r from-violet-600/30 to-indigo-600/30 px-6 py-3 text-sm font-semibold text-[var(--hush-ink)] shadow-[0_10px_30px_rgba(110,75,220,0.18)] transition hover:border-[var(--hush-accent)] hover:from-violet-600/40 hover:to-indigo-600/40 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
                  >
                    <Code2 className="h-5 w-5" />
                    Open Coding Workspace
                  </button>
                </div>
              </div>

              <p className="mt-5 max-w-[32ch] pb-1 text-xs leading-relaxed text-[var(--hush-muted)] sm:text-sm">
                By using Hush, you agree to our{' '}
                <button
                  type="button"
                  onClick={() => setLegalTopic('terms')}
                  className="underline underline-offset-3 hover:text-[var(--hush-ink)]"
                >
                  Terms
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => setLegalTopic('privacy')}
                  className="underline underline-offset-3 hover:text-[var(--hush-ink)]"
                >
                  Privacy Policy
                </button>
                .
              </p>
            </div>
          ) : (
            <MotionConfig reducedMotion="user">
              <LayoutGroup id="hush-thread">
                <div className="flex min-h-full flex-col pb-5 pt-2">
                  {activeChat?.messages.map((msg, idx) => {
                    if (msg.role === 'user') {
                      return (
                        <div
                          key={msg.id}
                          className="hush-msg-group relative mt-2 mb-7 max-w-[86%] self-end"
                        >
                          <div className="rounded-[22px] bg-[var(--hush-bubble)] px-5 py-3 text-[var(--hush-ink)]">
                            {msg.attachments && msg.attachments.length > 0 && (
                              <div className="mb-2 flex flex-wrap gap-2">
                                {msg.attachments.map((att) =>
                                  att.dataUrl ? (
                                    <img
                                      key={att.id}
                                      src={att.dataUrl}
                                      alt={att.name}
                                      referrerPolicy="no-referrer"
                                      className="max-h-36 rounded-xl border border-white/10 object-cover"
                                    />
                                  ) : (
                                    <span
                                      key={att.id}
                                      className="rounded-lg bg-black/20 px-2.5 py-1 text-xs text-[var(--hush-ink)]"
                                    >
                                      {att.name}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                            {msg.text && (
                              <p className="hush-veil-target m-0 whitespace-pre-wrap break-words leading-relaxed">
                                {msg.text}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isProcessingActive}
                            onClick={() => handleEditUserMessage(idx)}
                            aria-label="Edit message"
                            className="absolute -right-1.5 -bottom-3.5 flex h-8 w-8 items-center justify-center rounded-[10px] border-2 border-[var(--hush-bg)] bg-[var(--hush-btn)] text-[var(--hush-muted)] transition-colors hover:text-[var(--hush-ink)] disabled:opacity-40"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    }

                    const hasMascotHere =
                      mascotSlot.location === 'message' &&
                      mascotSlot.messageIndex === idx;
                    const isActivelyStreamingThis =
                      hasMascotHere && mascotSlot.isStreaming;
                    const isLastCompleted =
                      hasMascotHere && !mascotSlot.isStreaming;
                    const isConversationOnly = msg.interactionMode === 'conversation';
                    const isTaskMessage =
                      !isConversationOnly &&
                      (msg.interactionMode === 'task' ||
                        Boolean(msg.actions && msg.actions.length > 0) ||
                        Boolean(msg.reasoning));

                    return (
                      <div
                        key={msg.id}
                        data-testid={`assistant-msg-${idx}`}
                        className="hush-msg-group mb-5"
                      >
                        {state.tools.showReasoning && isTaskMessage && (
                          <div className="mb-1">
                            <button
                              type="button"
                              aria-expanded={Boolean(msg.reasoningOpen)}
                              onClick={() => handleToggleReasoning(msg.id)}
                              className="flex w-full items-center justify-between py-1.5 text-left text-sm text-[var(--hush-muted)] transition-colors hover:text-[var(--hush-ink)]"
                            >
                              <span>
                                {isActivelyStreamingThis
                                  ? 'Working through your task'
                                  : msg.actions && msg.actions.length > 0
                                    ? `Worked through your task (${msg.actions.length} steps)`
                                    : 'Worked through your task'}
                              </span>
                              <ChevronDown
                                className={`h-[18px] w-[18px] transition-transform duration-150 ${
                                  msg.reasoningOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {msg.reasoningOpen && (
                              <div className="my-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3.5 py-2.5 text-sm text-[var(--hush-muted)]">
                                {msg.actions && msg.actions.length > 0 && (
                                  <div className="mb-2 border-b border-[var(--hush-line)] pb-2">
                                    <LiveActionTrail
                                      actions={msg.actions}
                                      isActive={isActivelyStreamingThis}
                                    />
                                  </div>
                                )}
                                <p>
                                  {msg.reasoning ||
                                    'Processed your task and streamed the reply from Hush.'}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {isTaskMessage &&
                          (isActivelyStreamingThis ||
                            (state.deliveryMode === 'task-tracker' &&
                              !msg.reasoningOpen)) &&
                          msg.actions &&
                          msg.actions.length > 0 && (
                            <LiveActionTrail
                              actions={msg.actions}
                              isActive={isActivelyStreamingThis}
                            />
                          )}

                        {msg.text && (
                          <div
                            className={`hush-veil-target my-2 break-words ${
                              msg.isError ? 'text-rose-400' : 'text-[var(--hush-ink)]'
                            }`}
                          >
                            <FormattedMessage
                              text={msg.text}
                              messageId={msg.id}
                              isStreaming={isActivelyStreamingThis}
                              onOpenCodespace={(targetMsgId) =>
                                navigateToCodespace(targetMsgId)
                              }
                            />
                          </div>
                        )}

                        <TaskCardsList cards={msg.taskCards ?? []} />
                        <SourcesList sources={msg.sources ?? []} />

                        <div className="mt-2 flex min-h-[44px] items-center gap-2">
                          {hasMascotHere && (
                            <motion.div
                              layoutId="hush-thread-mascot"
                              transition={{
                                type: 'spring',
                                stiffness: 250,
                                damping: 26,
                                mass: 0.9,
                              }}
                              className="inline-flex items-center"
                            >
                              <HushMascot
                                size={isActivelyStreamingThis ? 40 : 38}
                                mood={
                                  isActivelyStreamingThis
                                    ? isConversationOnly
                                      ? 'idle'
                                      : 'processing'
                                    : justFinishedChatId === activeChat.id
                                      ? 'happy'
                                      : 'idle'
                                }
                                agentState={
                                  isActivelyStreamingThis
                                    ? isConversationOnly
                                      ? 'speaking'
                                      : agentState
                                    : speakingMsgId === msg.id
                                      ? 'speaking'
                                      : justFinishedChatId === activeChat.id
                                        ? 'success'
                                        : 'idle'
                                }
                                showBubble={isActivelyStreamingThis && !isConversationOnly}
                              />
                            </motion.div>
                          )}

                          <div className="flex-1" />

                          <button
                            type="button"
                            disabled={isActivelyStreamingThis || !msg.text}
                            onClick={() => void handleToggleReadAloud(msg)}
                            aria-label={
                              speakingMsgId === msg.id
                                ? 'Stop reading aloud'
                                : 'Read reply aloud'
                            }
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hush-btn)] text-[var(--hush-ink)] transition-colors hover:opacity-90 disabled:opacity-40"
                          >
                            {speakingMsgId === msg.id ? (
                              <VolumeX className="h-[17px] w-[17px] text-[var(--hush-accent)]" />
                            ) : (
                              <Volume2 className="h-[17px] w-[17px]" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isActivelyStreamingThis}
                            onClick={() => handleCopy(msg)}
                            aria-label="Copy reply"
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hush-btn)] text-[var(--hush-ink)] transition-colors hover:opacity-90 disabled:opacity-40"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="h-[17px] w-[17px] text-emerald-400" />
                            ) : (
                              <Copy className="h-[17px] w-[17px]" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={idx !== lastAssistantIndex || isProcessingActive}
                            onClick={() => handleRegenerate(idx)}
                            aria-label="Regenerate reply"
                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hush-btn)] text-[var(--hush-ink)] transition-colors hover:opacity-90 disabled:opacity-40"
                          >
                            <RotateCw className="h-[17px] w-[17px]" />
                          </button>
                        </div>

                        {isLastCompleted && (
                          <p className="mt-1 text-right text-[13px] text-[var(--hush-muted)]">
                            {sessionUser?.emailVerified
                              ? 'Synced to your Hush account'
                              : 'Saved on this device'}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {/* Processing state before first token arrives */}
                  {mascotSlot.location === 'pending' && (
                    <div data-testid="pending-processing-row" className="mb-5">
                      {pendingInteractionMode === 'task' && (
                        <LiveActionTrail
                          actions={
                            pendingActions.length > 0
                              ? pendingActions
                              : [
                                  {
                                    id: 'act-init',
                                    step: 'thinking',
                                    label: "I'm thinking & analyzing your task...",
                                    status: 'active',
                                  },
                                ]
                          }
                          isActive
                        />
                      )}
                      <TaskCardsList cards={pendingTaskCards} />
                      <SourcesList sources={pendingSources} />

                      <div className="mt-3 flex min-h-[48px] items-center gap-2">
                        <motion.div
                          layoutId="hush-thread-mascot"
                          transition={{
                            type: 'spring',
                            stiffness: 250,
                            damping: 26,
                            mass: 0.9,
                          }}
                          className="hush-mascot-float inline-flex items-center"
                        >
                          <HushMascot
                            size={42}
                            mood={pendingInteractionMode === 'task' ? 'processing' : 'idle'}
                            agentState={
                              pendingInteractionMode === 'task' ? agentState : 'speaking'
                            }
                            showBubble={pendingInteractionMode === 'task'}
                          />
                        </motion.div>
                        <div className="flex-1" />
                        <button
                          type="button"
                          disabled
                          aria-label="Copy reply"
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hush-btn)] text-[var(--hush-ink)] opacity-40"
                        >
                          <Copy className="h-[17px] w-[17px]" />
                        </button>
                        <button
                          type="button"
                          disabled
                          aria-label="Regenerate reply"
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--hush-btn)] text-[var(--hush-ink)] opacity-40"
                        >
                          <RotateCw className="h-[17px] w-[17px]" />
                        </button>
                      </div>
                    </div>
                  )}

                  {activeChat?.card && (
                    <div className="mb-4">
                      <div className="mb-2 flex items-center justify-between">
                        {mascotSlot.location === 'card' ? (
                          <motion.div
                            layoutId="hush-thread-mascot"
                            transition={{
                              type: 'spring',
                              stiffness: 250,
                              damping: 26,
                              mass: 0.9,
                            }}
                            className="inline-flex items-center"
                          >
                            <HushMascot size={36} mood="idle" />
                          </motion.div>
                        ) : (
                          <span />
                        )}
                        <span className="text-[13px] text-[var(--hush-muted)]">
                          Saved on this device
                        </span>
                      </div>
                      <QuestionCard
                        card={activeChat.card}
                    onSelect={(optIdx) =>
                      updateChat(activeChat.id, (c) => ({
                        ...c,
                        card: c.card
                          ? selectQuestionOption(c.card, optIdx)
                          : null,
                      }))
                    }
                    onStep={handleCardStep}
                    onToggleMinimize={() =>
                      updateChat(activeChat.id, (c) => ({
                        ...c,
                        card: c.card
                          ? { ...c.card, minimized: !c.card.minimized }
                          : null,
                      }))
                    }
                    onSkip={handleCardSkip}
                      />
                    </div>
                  )}
                </div>
              </LayoutGroup>
            </MotionConfig>
          )}
        </div>

        {/* Bottom Composer */}
        <div
          ref={composerAreaRef}
          className="hush-composer relative z-20 shrink-0 px-3.5 pt-1.5 pb-5 sm:px-8 sm:pb-7"
        >
          {attachmentNotice && (
            <div className="mb-2 flex items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-3.5 py-2 text-xs text-rose-400">
              <span>{attachmentNotice}</span>
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => setAttachmentNotice(null)}
                className="ml-2 text-[var(--hush-muted)] hover:text-[var(--hush-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="hush-composer-card relative rounded-[24px] border border-[var(--hush-line)] bg-[var(--hush-card)] px-5 pt-4 pb-3 transition-colors focus-within:border-[var(--hush-accent)]">
            {/* Attachment chips */}
            {pendingAttachments.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2 pr-12">
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-2.5 py-1.5 text-xs"
                  >
                    {att.dataUrl && (
                      <img
                        src={att.dataUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 rounded object-cover"
                      />
                    )}
                    <span className="max-w-[140px] truncate text-[var(--hush-ink)]">
                      {att.name}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${att.name}`}
                      onClick={() =>
                        setPendingAttachments((prev) =>
                          prev.filter((a) => a.id !== att.id)
                        )
                      }
                      className="text-[var(--hush-muted)] hover:text-[var(--hush-ink)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask anything…"
              aria-label="Message"
              className="block max-h-40 min-h-[30px] w-full resize-none bg-transparent pr-13 text-[16px] leading-relaxed text-[var(--hush-ink)] placeholder:text-[var(--hush-muted)] focus:outline-none"
            />

            {showSendButton && (
              <button
                type="button"
                onClick={() => handleSend()}
                aria-label={isProcessingActive ? 'Stop' : 'Send message'}
                className="absolute top-3 right-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--hush-accent)] text-white transition-transform hover:opacity-95 active:scale-95"
              >
                {isProcessingActive ? (
                  <Square className="h-4 w-4 fill-current" />
                ) : (
                  <ArrowUp className="h-5 w-5" />
                )}
              </button>
            )}

            {/* Popovers anchored cleanly above the toolbar */}
            <div className="relative mt-3 flex items-center gap-1">
              <AttachmentMenu
                open={attachMenuOpen}
                onUploadClick={() => {
                  setAttachMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                onSketchClick={() => {
                  setAttachMenuOpen(false);
                  setSketchModalOpen(true);
                }}
                onPromptStarterClick={() => {
                  setAttachMenuOpen(false);
                  setState((prev) => ({
                    ...prev,
                    tools: { ...prev.tools, clarifyQuestions: true },
                  }));
                  setInputText('Help me plan a focused analytics dashboard');
                  setTimeout(() => textareaRef.current?.focus(), 20);
                }}
              />

              <ToolsPopover
                open={toolsMenuOpen}
                tools={state.tools}
                serviceRole={state.serviceRole}
                deliveryMode={state.deliveryMode}
                onChange={(nextTools) =>
                  setState((prev) => ({ ...prev, tools: nextTools }))
                }
                onChangeRole={(role) =>
                  setState((prev) => ({ ...prev, serviceRole: role }))
                }
                onChangeDeliveryMode={(mode) =>
                  setState((prev) => ({ ...prev, deliveryMode: mode }))
                }
              />

              <ModelPopover
                open={modelMenuOpen}
                model={state.model}
                onSelect={(model: ModelChoice) => {
                  setState((prev) => ({ ...prev, model }));
                  setModelMenuOpen(false);
                }}
              />

              <button
                type="button"
                aria-label="Add attachment"
                aria-expanded={attachMenuOpen}
                onClick={() => {
                  setAttachMenuOpen((v) => !v);
                  setToolsMenuOpen(false);
                  setModelMenuOpen(false);
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-[var(--hush-btn)] ${
                  attachMenuOpen
                    ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                    : 'text-[var(--hush-ink)]'
                }`}
              >
                <Plus className="h-5 w-5" />
              </button>

              <button
                type="button"
                aria-expanded={toolsMenuOpen}
                onClick={() => {
                  setToolsMenuOpen((v) => !v);
                  setAttachMenuOpen(false);
                  setModelMenuOpen(false);
                }}
                className={`flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium whitespace-nowrap transition-colors hover:bg-[var(--hush-btn)] ${
                  toolsMenuOpen || state.serviceRole !== 'auto'
                    ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                    : 'text-[var(--hush-ink)]'
                }`}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" />
                <span>Tools</span>
                {state.serviceRole !== 'auto' && (
                  <span className="hidden text-xs text-[var(--hush-accent)] sm:inline">
                    ·{' '}
                    {SERVICE_ROLES.find((r) => r.id === state.serviceRole)?.label}
                  </span>
                )}
              </button>

              <div className="flex-1" />

              <button
                type="button"
                onClick={handleToggleVoice}
                aria-label={isListening ? 'Stop voice input' : 'Voice input'}
                aria-pressed={isListening}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors hover:bg-[var(--hush-btn)] ${
                  isListening
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'text-[var(--hush-ink)]'
                }`}
              >
                {isListening ? (
                  <MicOff className="h-[19px] w-[19px]" />
                ) : (
                  <Mic className="h-[19px] w-[19px]" />
                )}
              </button>

              <button
                type="button"
                aria-expanded={modelMenuOpen}
                onClick={() => {
                  setModelMenuOpen((v) => !v);
                  setAttachMenuOpen(false);
                  setToolsMenuOpen(false);
                }}
                className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium whitespace-nowrap text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)]"
              >
                <span>
                  {state.model.includes(':') ? state.model.replace(':', ' · ') : 'Gemini · gemini-3.5-flash-lite'}
                </span>
                <ChevronDown className="h-4 w-4 text-[var(--hush-muted)]" />
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.txt,.md,.markdown,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.yml,.yaml"
            className="hidden"
            onChange={handleFileSelected}
          />
        </div>
      </main>

      <aside className="hush-context-panel hidden lg:flex" aria-label="Hush AI assistant panel">
        <div className="hush-context-heading">
          <span className="hush-context-live-dot" />
          <span>AI Assistant</span>
        </div>
        <div className="hush-context-model">
          <span className="hush-context-model-icon"><HushMascot size={22} /></span>
          <span className="min-w-0 flex-1 truncate">{state.model.includes(':') ? state.model.replace(':', ' · ') : 'Gemini · gemini-3.5-flash-lite'}</span>
          <span className="hush-context-ready">Ready</span>
        </div>
        <div className="hush-context-card">
          <span className="hush-context-card-icon"><Code2 className="h-4 w-4" /></span>
          <div>
            <p className="hush-context-card-title">{isHeroView ? 'Start building with HUSH' : 'Keep working with HUSH'}</p>
            <p className="hush-context-card-copy">{isHeroView ? 'Describe an idea or open the coding workspace to build a project.' : 'Ask a follow-up, attach files, or turn your request into a coding task.'}</p>
          </div>
        </div>
        <button type="button" className="hush-context-action" onClick={() => navigateToCodespace()}>
          <Code2 className="h-4 w-4" />
          Open Coding Workspace
        </button>
        <div className="hush-context-footer">
          <span className="hush-context-live-dot" />
          HUSH workspace is ready
        </div>
      </aside>

      <React.Suspense fallback={<LazySurfaceFallback />}>
      {sketchModalOpen && (
        <SketchModal
          open
          onClose={() => setSketchModalOpen(false)}
          onAttach={(att) =>
            setPendingAttachments((prev) => [...prev, att].slice(0, 4))
          }
        />
      )}
      {legalTopic && (
        <LegalModal topic={legalTopic} onClose={() => setLegalTopic(null)} />
      )}
      {billingOpen && (
        <BillingPlansModal open onClose={() => setBillingOpen(false)} />
      )}
      {adminOpen && (sessionUser?.roleId === 'super_admin' || sessionUser?.roleId === 'admin') && (
        <AdminDashboard
          open
          onClose={() => {
            window.history.replaceState({}, '', '/');
            setAdminOpen(false);
          }}
        />
      )}
      {studioOpen && (
        <WorkspaceHubModal
          open
          initialTab={studioTab}
          onClose={() => setStudioOpen(false)}
          sessionUser={sessionUser}
          profile={userProfile}
          onProfileUpdated={(next) => setUserProfile(next)}
          onUsePromptInChat={(prompt) => handleSend(prompt)}
        />
      )}
      </React.Suspense>
    </div>
  );
}
