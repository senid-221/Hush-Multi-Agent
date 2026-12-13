import type {
  HushServiceRole,
  PromptInteractionMode,
  ResponseDeliveryMode,
  TaskSummaryCard,
} from './hushServices';

export type ThemeMode = 'dark' | 'light';
export type ModelChoice = string;

export interface AttachmentItem {
  id: string;
  name: string;
  kind: 'image' | 'sketch' | 'text';
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  textContent?: string;
}

export interface ActionStep {
  id: string;
  step: string;
  label: string;
  status: 'active' | 'done';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  interactionMode?: PromptInteractionMode;
  reasoning?: string;
  reasoningOpen?: boolean;
  isError?: boolean;
  attachments?: AttachmentItem[];
  actions?: ActionStep[];
  sources?: GroundingSource[];
  taskCards?: TaskSummaryCard[];
}

export interface QuestionOption {
  title: string;
  subtitle: string;
}

export interface QuestionItem {
  prompt: string;
  options: QuestionOption[];
}

export interface QuestionCardState {
  questions: QuestionItem[];
  currentIndex: number;
  selections: Array<number | null>;
  minimized: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  card: QuestionCardState | null;
  updatedAt: number;
}

export interface ToolSettings {
  showReasoning: boolean;
  clarifyQuestions: boolean;
  responseStyle: 'concise' | 'detailed';
}

export interface PersistedState {
  chats: ChatSession[];
  activeId: string | null;
  veil: boolean;
  theme: ThemeMode;
  model: ModelChoice;
  serviceRole: HushServiceRole;
  deliveryMode: ResponseDeliveryMode;
  tools: ToolSettings;
}

export const STORAGE_KEY = 'hush-chats-v3';
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  showReasoning: true,
  clarifyQuestions: false,
  responseStyle: 'concise',
};

export function createInitialState(): PersistedState {
  return {
    chats: [],
    activeId: null,
    veil: false,
    theme: 'dark',
    model: 'gemini:gemini-3.5-flash-lite',
    serviceRole: 'auto',
    deliveryMode: 'direct',
    tools: { ...DEFAULT_TOOL_SETTINGS },
  };
}

export function deriveChatTitle(text: string, hasAttachments = false): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) {
    return hasAttachments ? 'Visual attachment' : 'New chat';
  }
  return clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
}

export function createChatSession(
  firstPrompt: string,
  hasAttachments = false,
  id = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
): ChatSession {
  return {
    id,
    title: deriveChatTitle(firstPrompt, hasAttachments),
    messages: [],
    card: null,
    updatedAt: Date.now(),
  };
}

export function createQuestionCard(questions: QuestionItem[]): QuestionCardState | null {
  if (!Array.isArray(questions) || questions.length === 0) {
    return null;
  }
  return {
    questions,
    currentIndex: 0,
    selections: questions.map(() => null),
    minimized: false,
  };
}

export function selectQuestionOption(
  card: QuestionCardState,
  optionIndex: number
): QuestionCardState {
  if (
    optionIndex < 0 ||
    optionIndex >= (card.questions[card.currentIndex]?.options.length ?? 0)
  ) {
    return card;
  }
  const nextSelections = [...card.selections];
  nextSelections[card.currentIndex] =
    nextSelections[card.currentIndex] === optionIndex ? null : optionIndex;
  return {
    ...card,
    selections: nextSelections,
  };
}

export function stepQuestionCard(
  card: QuestionCardState,
  delta: number
): { card: QuestionCardState; finished: boolean } {
  const nextIndex = card.currentIndex + delta;
  if (nextIndex < 0) {
    return { card, finished: false };
  }
  if (nextIndex >= card.questions.length) {
    return { card, finished: true };
  }
  return {
    card: { ...card, currentIndex: nextIndex },
    finished: false,
  };
}

export function formatClarificationSummary(card: QuestionCardState): string {
  const lines = card.questions.map((q, idx) => {
    const sel = card.selections[idx];
    const answer = sel !== null && q.options[sel] ? q.options[sel].title : 'Skipped';
    return `- ${q.prompt}: ${answer}`;
  });
  return `Here are my preferences:\n${lines.join('\n')}`;
}

export function truncateMessagesForEdit(
  messages: ChatMessage[],
  messageIndex: number
): { remaining: ChatMessage[]; editedText: string; editedAttachments: AttachmentItem[] } {
  const target = messages[messageIndex];
  if (!target || target.role !== 'user') {
    return { remaining: messages, editedText: '', editedAttachments: [] };
  }
  return {
    remaining: messages.slice(0, messageIndex),
    editedText: target.text,
    editedAttachments: target.attachments ? [...target.attachments] : [],
  };
}

export function truncateMessagesForRegenerate(
  messages: ChatMessage[],
  assistantIndex: number
): ChatMessage[] {
  const target = messages[assistantIndex];
  if (!target || target.role !== 'assistant') {
    return messages;
  }
  return messages.slice(0, assistantIndex);
}

export function validateAttachmentFile(file: {
  name: string;
  size: number;
  type: string;
}): { ok: true; kind: 'image' | 'text' } | { ok: false; error: string } {
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `"${file.name}" exceeds the 5 MB attachment limit.` };
  }
  if (file.type.startsWith('image/')) {
    return { ok: true, kind: 'image' };
  }
  const textExt = /\.(txt|md|markdown|json|csv|ts|tsx|js|jsx|py|html|css|scss|cpp|cc|cxx|h|hpp|sql|xml|yml|yaml)$/i;
  if (file.type.startsWith('text/') || file.type === 'application/json' || textExt.test(file.name)) {
    return { ok: true, kind: 'text' };
  }
  return {
    ok: false,
    error: `Unsupported file type for "${file.name}". Choose an image or plain-text document.`,
  };
}

export type ThreadMascotSlot =
  | { location: 'none' }
  | { location: 'pending' }
  | { location: 'message'; messageIndex: number; isStreaming: boolean }
  | { location: 'card' };

export function getThreadMascotSlot(
  messages: ChatMessage[],
  isProcessing: boolean,
  hasCard: boolean
): ThreadMascotSlot {
  if (messages.length === 0) {
    return isProcessing ? { location: 'pending' } : { location: 'none' };
  }
  const lastIndex = messages.length - 1;
  const lastMsg = messages[lastIndex];

  if (isProcessing) {
    if (lastMsg.role === 'user') {
      return { location: 'pending' };
    }
    return { location: 'message', messageIndex: lastIndex, isStreaming: true };
  }

  if (hasCard) {
    return { location: 'card' };
  }

  if (lastMsg.role === 'assistant') {
    return { location: 'message', messageIndex: lastIndex, isStreaming: false };
  }

  return { location: 'none' };
}

export function upsertActionStep(
  existing: ActionStep[],
  next: { step: string; label: string }
): ActionStep[] {
  const closed = existing.map((item) =>
    item.status === 'active' ? { ...item, status: 'done' as const } : item
  );
  return [
    ...closed,
    {
      id: `act-${closed.length}-${next.step}`,
      step: next.step,
      label: next.label,
      status: 'active',
    },
  ];
}

export function completeAllActions(existing: ActionStep[]): ActionStep[] {
  return existing.map((item) => ({ ...item, status: 'done' as const }));
}

export function deserializeState(raw: string | null): PersistedState {
  const fallback = createInitialState();
  if (!raw) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const validRoles: HushServiceRole[] = [
      'auto',
      'ict-teacher',
      'tech-solver',
      'gov-services',
      'rra-mifotra',
      'docs-email',
      'cyber-business',
      'modern-tech',
      'coding-agent',
      'erm-systems',
      'lc-os',
      'it-market',
      'it-booking',
    ];
    const validDelivery: ResponseDeliveryMode[] = ['direct', 'task-tracker', 'clarify'];
    return {
      chats: Array.isArray(parsed.chats) ? parsed.chats : [],
      activeId: typeof parsed.activeId === 'string' ? parsed.activeId : null,
      veil: Boolean(parsed.veil),
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      model: typeof parsed.model === 'string' && parsed.model.includes(':') ? (parsed.model === 'gemini:gemini-2.5-flash' ? 'gemini:gemini-3.5-flash-lite' : parsed.model) : 'gemini:gemini-3.5-flash-lite',
      serviceRole:
        parsed.serviceRole && validRoles.includes(parsed.serviceRole)
          ? parsed.serviceRole
          : 'auto',
      deliveryMode:
        parsed.deliveryMode && validDelivery.includes(parsed.deliveryMode)
          ? parsed.deliveryMode
          : 'direct',
      tools: {
        showReasoning:
          parsed.tools?.showReasoning !== undefined
            ? Boolean(parsed.tools.showReasoning)
            : DEFAULT_TOOL_SETTINGS.showReasoning,
        clarifyQuestions: Boolean(parsed.tools?.clarifyQuestions),
        responseStyle: parsed.tools?.responseStyle === 'detailed' ? 'detailed' : 'concise',
      },
    };
  } catch {
    return fallback;
  }
}
