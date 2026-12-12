import type { HushUser } from '../auth';
import { getAuthHeaders } from '../auth';
import type { ChatMessage, ChatSession } from '../utils/chatLogic';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  roleId: 'super_admin' | 'admin' | 'trainer' | 'cyber_cafe_worker' | 'learner';
  accountStatus: 'active' | 'suspended' | 'pending';
  preferredLanguage: 'en' | 'rw' | 'fr';
  skillLevel: 'beginner' | 'intermediate' | 'advanced';
  cyberCafeName?: string;
  district?: string;
  phone?: string;
  email?: string;
}

export interface CertificateRecord {
  id: string; courseId: string; courseTitle: string; recipientName: string;
  certificateCode: string; score: number;
}
export interface PracticeEvalSummary {
  id: string; sessionId: string; overallScore: number; accuracyScore: number;
  procedureScore: number; communicationScore: number; privacyScore: number; feedback: string;
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: { ...authHeaders, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message || `Request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function bootstrapUserProfile(_user: HushUser): Promise<UserProfileRecord | null> {
  const data = await api<{ profile: UserProfileRecord }>('/api/auth/profile');
  return data.profile;
}

export async function updateUserProfileSettings(
  patch: Pick<UserProfileRecord, 'displayName' | 'preferredLanguage' | 'skillLevel' | 'cyberCafeName' | 'district' | 'phone'>
): Promise<void> {
  await api('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function syncConversationMessage(params: {
  chat: ChatSession;
  serviceRole: string;
  deliveryMode: 'direct' | 'task-tracker' | 'clarify';
  message: ChatMessage;
}): Promise<void> {
  await api('/api/conversations/sync', {
    method: 'POST',
    body: JSON.stringify({
      conversationId: params.chat.id,
      title: params.chat.title,
      serviceRole: params.serviceRole,
      deliveryMode: params.deliveryMode,
      message: {
        id: params.message.id,
        role: params.message.role,
        content: params.message.text,
        metadata: {
          reasoning: params.message.reasoning || undefined,
          isError: params.message.isError,
        },
      },
    }),
  });
}

export async function saveAssessmentResult(params: {
  quizId: string; courseId: string; score: number; passed: boolean;
  certificate?: { certificateCode: string; courseId: string; courseTitle: string; recipientName: string; score: number };
}): Promise<void> {
  await api('/api/workspace/assessments', { method: 'POST', body: JSON.stringify(params) });
}

export async function savePracticeEvaluation(params: {
  scenarioId: string; scenarioTitle: string; skillId: string; turnCount: number;
  evaluation: { overallScore: number; accuracyScore: number; procedureScore: number; communicationScore: number; privacyScore: number; feedback: string };
}): Promise<void> {
  await api('/api/workspace/practice-evaluations', { method: 'POST', body: JSON.stringify(params) });
}

export async function saveFileAssetMetadata(params: {
  fileName: string; mimeType: string; sizeBytes: number;
  purpose: 'document' | 'ocr' | 'cv' | 'attachment' | 'pdf_export';
}): Promise<void> {
  await api('/api/workspace/file-assets', { method: 'POST', body: JSON.stringify(params) });
}

export async function fetchUserWorkspaceRecords(): Promise<{
  certificates: CertificateRecord[];
  practiceEvaluations: PracticeEvalSummary[];
}> {
  return api('/api/workspace/records');
}

export async function fetchSavedConversations(): Promise<ChatSession[]> {
  const data = await api<{ conversations: Array<{
    id: string; title: string; updatedAt: string;
    messages: Array<{ id: string; role: string; content: string; metadata?: Record<string, unknown> | null; createdAt: string }>;
  }> }>('/api/conversations');
  return data.conversations.map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    card: null,
    updatedAt: new Date(conversation.updatedAt).getTime(),
    messages: conversation.messages.flatMap((message) => {
      const role = message.role.toLowerCase();
      if (role !== 'user' && role !== 'assistant') return [];
      return [{
        id: message.id,
        role: role as 'user' | 'assistant',
        text: message.content,
        reasoning: typeof message.metadata?.reasoning === 'string' ? message.metadata.reasoning : undefined,
        isError: typeof message.metadata?.isError === 'boolean' ? message.metadata.isError : undefined,
      }];
    }),
  }));
}
