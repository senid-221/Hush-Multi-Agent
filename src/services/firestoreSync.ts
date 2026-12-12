import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../firebase';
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

const BOOTSTRAP_ADMIN_EMAIL = 'iremeairwanda@gmail.com';

function safeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function getVerifiedUid(): string | null {
  const user = auth.currentUser;
  if (!isFirebaseConfigured || !user || !user.emailVerified) return null;
  return user.uid;
}

export async function bootstrapUserProfile(
  user: User
): Promise<UserProfileRecord | null> {
  if (!isFirebaseConfigured || !user.emailVerified) return null;
  const uid = safeFirestoreId(user.uid, 'user');
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let profile: UserProfileRecord;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    const isBootstrapAdmin =
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

    if (!snap.exists()) {
      profile = {
        uid,
        displayName: (user.displayName || user.email || 'HUSH Worker').slice(0, 120),
        roleId: isBootstrapAdmin ? 'super_admin' : 'cyber_cafe_worker',
        accountStatus: 'active',
        preferredLanguage: 'en',
        skillLevel: 'beginner',
      };
      await setDoc(doc(db, 'users', uid), {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      profile = {
        uid,
        displayName: String(data.displayName || user.displayName || 'HUSH Worker'),
        roleId: (data.roleId as UserProfileRecord['roleId']) || 'cyber_cafe_worker',
        accountStatus:
          (data.accountStatus as UserProfileRecord['accountStatus']) || 'active',
        preferredLanguage:
          (data.preferredLanguage as UserProfileRecord['preferredLanguage']) || 'en',
        skillLevel:
          (data.skillLevel as UserProfileRecord['skillLevel']) || 'beginner',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!privSnap.exists()) {
      await setDoc(doc(db, 'users', uid, 'private', 'info'), {
        uid,
        email: (user.email || 'user@hush.rw').slice(0, 254),
        updatedAt: serverTimestamp(),
      });
    } else {
      const pData = privSnap.data();
      profile.email = typeof pData.email === 'string' ? pData.email : user.email || undefined;
      profile.phone = typeof pData.phone === 'string' ? pData.phone : undefined;
      profile.cyberCafeName =
        typeof pData.cyberCafeName === 'string' ? pData.cyberCafeName : undefined;
      profile.district = typeof pData.district === 'string' ? pData.district : undefined;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return profile;
}

export async function updateUserProfileSettings(
  patch: Pick<
    UserProfileRecord,
    'displayName' | 'preferredLanguage' | 'skillLevel' | 'cyberCafeName' | 'district' | 'phone'
  >
): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid || !auth.currentUser) return;
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: patch.displayName.trim().slice(0, 120) || 'HUSH Worker',
      preferredLanguage: patch.preferredLanguage,
      skillLevel: patch.skillLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const privPath = `users/${uid}/private/info`;
  try {
    const privPayload: Record<string, unknown> = {
      uid,
      email: (auth.currentUser.email || 'user@hush.rw').slice(0, 254),
      updatedAt: serverTimestamp(),
    };
    if (patch.phone?.trim()) privPayload.phone = patch.phone.trim().slice(0, 32);
    if (patch.cyberCafeName?.trim()) {
      privPayload.cyberCafeName = patch.cyberCafeName.trim().slice(0, 120);
    }
    if (patch.district?.trim()) privPayload.district = patch.district.trim().slice(0, 80);
    await setDoc(doc(db, 'users', uid, 'private', 'info'), privPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privPath);
  }
}

export async function syncConversationMessageToFirestore(params: {
  chat: ChatSession;
  serviceRole: string;
  deliveryMode: 'direct' | 'task-tracker' | 'clarify';
  message: ChatMessage;
}): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  const convId = safeFirestoreId(params.chat.id, 'chat');
  const msgId = safeFirestoreId(params.message.id, 'msg');
  const convPath = `conversations/${convId}`;
  const msgPath = `conversations/${convId}/messages/${msgId}`;

  try {
    const convRef = doc(db, 'conversations', convId);
    const convSnap = await getDoc(convRef);
    if (!convSnap.exists()) {
      await setDoc(convRef, {
        id: convId,
        userId: uid,
        title: (params.chat.title || 'New chat').slice(0, 140),
        serviceRole: (params.serviceRole || 'auto').slice(0, 40),
        deliveryMode: params.deliveryMode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(convRef, {
        title: (params.chat.title || 'New chat').slice(0, 140),
        serviceRole: (params.serviceRole || 'auto').slice(0, 40),
        deliveryMode: params.deliveryMode,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }

  try {
    const msgRef = doc(db, 'conversations', convId, 'messages', msgId);
    const msgSnap = await getDoc(msgRef);
    if (!msgSnap.exists()) {
      const payload: Record<string, unknown> = {
        id: msgId,
        conversationId: convId,
        userId: uid,
        role: params.message.role,
        text: (params.message.text || '').slice(0, 32000),
        createdAt: serverTimestamp(),
      };
      if (params.message.reasoning) {
        payload.reasoning = params.message.reasoning.slice(0, 2000);
      }
      if (typeof params.message.isError === 'boolean') {
        payload.isError = params.message.isError;
      }
      await setDoc(msgRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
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
  const uid = getVerifiedUid();
  if (!uid) return;
  const assessId = safeFirestoreId(`asm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const assessPath = `assessments/${assessId}`;
  try {
    await setDoc(doc(db, 'assessments', assessId), {
      id: assessId,
      userId: uid,
      quizId: safeFirestoreId(params.quizId),
      courseId: safeFirestoreId(params.courseId),
      score: Math.max(0, Math.min(100, Math.round(params.score))),
      passed: Boolean(params.passed),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, assessPath);
  }

  if (params.certificate) {
    const certId = safeFirestoreId(params.certificate.certificateCode);
    const certPath = `certificates/${certId}`;
    try {
      await setDoc(doc(db, 'certificates', certId), {
        id: certId,
        userId: uid,
        courseId: safeFirestoreId(params.certificate.courseId),
        courseTitle: params.certificate.courseTitle.slice(0, 160),
        recipientName: params.certificate.recipientName.slice(0, 120),
        certificateCode: params.certificate.certificateCode.slice(0, 48),
        score: Math.max(0, Math.min(100, Math.round(params.certificate.score))),
        issuedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, certPath);
    }
  }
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
  const uid = getVerifiedUid();
  if (!uid) return;
  const sessionId = safeFirestoreId(`prac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const evalId = safeFirestoreId(`eval-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);

  const sessionPath = `practice_sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'practice_sessions', sessionId), {
      id: sessionId,
      userId: uid,
      scenarioId: safeFirestoreId(params.scenarioId),
      scenarioTitle: params.scenarioTitle.slice(0, 160),
      skillId: safeFirestoreId(params.skillId),
      status: 'completed',
      turnCount: Math.max(0, Math.min(100, Math.round(params.turnCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
  }

  const evalPath = `practice_evaluations/${evalId}`;
  try {
    await setDoc(doc(db, 'practice_evaluations', evalId), {
      id: evalId,
      sessionId,
      userId: uid,
      overallScore: Math.round(params.evaluation.overallScore),
      accuracyScore: Math.round(params.evaluation.accuracyScore),
      procedureScore: Math.round(params.evaluation.procedureScore),
      communicationScore: Math.round(params.evaluation.communicationScore),
      privacyScore: Math.round(params.evaluation.privacyScore),
      feedback: params.evaluation.feedback.slice(0, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, evalPath);
  }
}

export async function saveFileAssetMetadataToFirestore(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: 'document' | 'ocr' | 'cv' | 'attachment' | 'pdf_export';
}): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;
  const fileId = safeFirestoreId(`file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const filePath = `file_assets/${fileId}`;
  try {
    await setDoc(doc(db, 'file_assets', fileId), {
      id: fileId,
      userId: uid,
      fileName: params.fileName.slice(0, 180) || 'document.pdf',
      mimeType: params.mimeType.slice(0, 120) || 'application/pdf',
      sizeBytes: Math.max(0, Math.min(10485760, Math.round(params.sizeBytes))),
      purpose: params.purpose,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, filePath);
  }
}

export async function fetchUserWorkspaceRecords(): Promise<{
  certificates: CertificateRecord[];
  practiceEvaluations: PracticeEvalSummary[];
}> {
  const uid = getVerifiedUid();
  if (!uid) return { certificates: [], practiceEvaluations: [] };

  let certificates: CertificateRecord[] = [];
  try {
    const qCerts = query(
      collection(db, 'certificates'),
      where('userId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(qCerts);
    certificates = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        courseId: String(data.courseId || ''),
        courseTitle: String(data.courseTitle || ''),
        recipientName: String(data.recipientName || ''),
        certificateCode: String(data.certificateCode || ''),
        score: Number(data.score || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'certificates');
  }

  let practiceEvaluations: PracticeEvalSummary[] = [];
  try {
    const qEvals = query(
      collection(db, 'practice_evaluations'),
      where('userId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(qEvals);
    practiceEvaluations = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        sessionId: String(data.sessionId || ''),
        overallScore: Number(data.overallScore || 0),
        accuracyScore: Number(data.accuracyScore || 0),
        procedureScore: Number(data.procedureScore || 0),
        communicationScore: Number(data.communicationScore || 0),
        privacyScore: Number(data.privacyScore || 0),
        feedback: String(data.feedback || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'practice_evaluations');
  }

  return { certificates, practiceEvaluations };
}
