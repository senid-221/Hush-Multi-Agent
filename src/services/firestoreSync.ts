import type { HushUser } from '../firebase';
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
  id: string;
  courseId: string;
  courseTitle: string;
  recipientName: string;
  certificateCode: string;
  score: number;
}

export interface PracticeEvalSummary {
  id: string;
  sessionId: string;
  overallScore: number;
  accuracyScore: number;
  procedureScore: number;
  communicationScore: number;
  privacyScore: number;
  feedback: string;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init?.headers || {}),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { message?: string; code?: string };
    throw new Error(payload.message || payload.code || `HUSH API request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function bootstrapUserProfile(_user: HushUser): Promise<UserProfileRecord | null> {
  const result = await api<{ profile: UserProfileRecord }>('/api/auth/profile');
  return result.profile || null;
}

export async function updateUserProfileSettings(
  patch: Pick<UserProfileRecord, 'displayName' | 'preferredLanguage' | 'skillLevel' | 'cyberCafeName' | 'district' | 'phone'>
): Promise<void> {
  await api('/api/auth/profile', { method: 'PATCH', body: JSON.stringify(patch) });
}

export async function syncConversationMessageToFirestore(params: {
  chat: ChatSession;
  serviceRole: string;
  deliveryMode: 'direct' | 'task-tracker' | 'clarify';
  message: ChatMessage;
}): Promise<void> {
  await api('/api/auth/conversations/sync', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function saveAssessmentResultToFirestore(params: {
  quizId: string;
  courseId: string;
  score: number;
  passed: boolean;
  certificate?: {
    certificateCode: string;
    courseId: string;
    courseTitle: string;
    recipientName: string;
    score: number;
  };
}): Promise<void> {
  await api('/api/auth/assessments', { method: 'POST', body: JSON.stringify(params) });
}

export async function savePracticeEvaluationToFirestore(params: {
  scenarioId: string;
  scenarioTitle: string;
  skillId: string;
  turnCount: number;
  evaluation: {
    overallScore: number;
    accuracyScore: number;
    procedureScore: number;
    communicationScore: number;
    privacyScore: number;
    feedback: string;
  };
}): Promise<void> {
  await api('/api/auth/practice-evaluations', { method: 'POST', body: JSON.stringify(params) });
}

export async function saveFileAssetMetadataToFirestore(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: 'document' | 'ocr' | 'cv' | 'attachment' | 'pdf_export';
}): Promise<void> {
  await api('/api/auth/file-assets', { method: 'POST', body: JSON.stringify(params) });
}

export async function fetchUserWorkspaceRecords(): Promise<{
  certificates: CertificateRecord[];
  practiceEvaluations: PracticeEvalSummary[];
}> {
  return api('/api/auth/workspace-records');
}
