import React, { useEffect, useState } from 'react';
import type { HushUser as User } from '../auth';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  LogIn,
  LogOut,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  getAuthHeaders,
  isGoogleOAuthConfigured,
  signInWithGoogle,
  signOutUser,
} from '../auth';
import {
  fetchUserWorkspaceRecords,
  saveAssessmentResult,
  saveFileAssetMetadata,
  savePracticeEvaluation,
  updateUserProfileSettings,
  type CertificateRecord,
  type PracticeEvalSummary,
  type UserProfileRecord,
} from '../services/workspaceSync';

export type WorkspaceTab =
  | 'account'
  | 'learning'
  | 'practice'
  | 'documents'
  | 'admin';

interface WorkspaceHubModalProps {
  open: boolean;
  initialTab?: WorkspaceTab;
  onClose: () => void;
  sessionUser: User | null;
  profile: UserProfileRecord | null;
  onProfileUpdated: (next: UserProfileRecord) => void;
  onUsePromptInChat: (prompt: string) => void;
}

interface CourseSummary {
  id: string;
  title: string;
  skillId: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  description: string;
  lessonCount: number;
  quizId: string;
}

interface CourseDetail extends CourseSummary {
  lessons: Array<{
    id: string;
    orderIndex: number;
    title: string;
    objectives: string[];
    explanation: string;
    practicalDemo: string;
    steps: string[];
    realWorldExample: string;
    exercise: string;
    assessment: string;
    feedbackRules: string;
  }>;
  quiz: {
    id: string;
    title: string;
    passingScore: number;
    questions: Array<{
      id: string;
      prompt: string;
      options: string[];
    }>;
  };
}

interface PracticeScenario {
  id: string;
  title: string;
  skillId: string;
  customerPersona: string;
  openingMessage: string;
  goalChecklist: string[];
  isolationNotice: string;
}

interface SkillSummary {
  id: string;
  code: string;
  name: string;
  description: string;
  version: string;
  category: string;
  enabled: boolean;
  safetyGuardrails: string[];
}

function formatFriendlyError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message.trim();
  if (msg.startsWith('{') && msg.includes('"error"')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // ignore parse failure
    }
  }
  return msg || fallback;
}

export const WorkspaceHubModal: React.FC<WorkspaceHubModalProps> = ({
  open,
  initialTab = 'learning',
  onClose,
  sessionUser,
  profile,
  onProfileUpdated,
  onUsePromptInChat,
}) => {
  const [tab, setTab] = useState<WorkspaceTab>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Account form state
  const [displayName, setDisplayName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'rw' | 'fr'>('en');
  const [skillLevel, setSkillLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [cyberCafeName, setCyberCafeName] = useState('');
  const [district, setDistrict] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Learning state
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<CourseDetail | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizResult, setQuizResult] = useState<{
    score: number;
    passed: boolean;
    passingScore: number;
    certificate?: {
      certificateCode: string;
      courseTitle: string;
      recipientName: string;
      score: number;
      issuedAt: string;
    };
  } | null>(null);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);

  // Practice state
  const [scenarios, setScenarios] = useState<PracticeScenario[]>([]);
  const [activeScenario, setActiveScenario] = useState<PracticeScenario | null>(null);
  const [practiceTranscript, setPracticeTranscript] = useState<
    Array<{ role: 'customer' | 'worker'; text: string }>
  >([]);
  const [practiceInput, setPracticeInput] = useState('');
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [practiceEval, setPracticeEval] = useState<{
    overallScore: number;
    accuracyScore: number;
    procedureScore: number;
    communicationScore: number;
    privacyScore: number;
    feedback: string;
    recommendations: string[];
  } | null>(null);
  const [savedEvals, setSavedEvals] = useState<PracticeEvalSummary[]>([]);

  // Documents & RAG state
  const [pdfKind, setPdfKind] = useState<
    'cv' | 'cover_letter' | 'official_letter' | 'business_doc' | 'image_to_pdf'
  >('cv');
  const [pdfTitle, setPdfTitle] = useState('Aline Uwase - Accounting CV');
  const [pdfAuthor, setPdfAuthor] = useState('Aline Uwase');
  const [pdfBody, setPdfBody] = useState(
    'PROFILE:\nDetail-oriented Cyber Cafe and office administration specialist in Kigali.\n\nEXPERIENCE:\n- Digital Services Attendant, Kigali ICT Hub (2024 - Present)\n  Assisted citizens with IremboGov, MIFOTRA applications, and print-ready PDFs.\n\nSKILLS:\n- Microsoft Word, Excel, PowerPoint, PDF formatting\n- Irembo, RRA e-Tax, MIFOTRA e-Recruitment guidance'
  );
  const [pdfImageDataUrl, setPdfImageDataUrl] = useState<string>('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState<{
    extractedText: string;
    detectedLanguage: string;
    summary: string;
  } | null>(null);
  const [ragQuery, setRagQuery] = useState('Irembo Mobile Money');
  const [ragHits, setRagHits] = useState<
    Array<{
      chunkId: string;
      title: string;
      agency: string;
      sourceUrl: string;
      verified: boolean;
      snippet: string;
    }>
  >([]);

  // Skills & Admin state
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [adminOverview, setAdminOverview] = useState<{
    monitoring: {
      totalRequests: number;
      avgLatencyMs: number;
      estimatedTokens: number;
      recentAudits: Array<{
        id: string;
        action: string;
        outcome: string;
        detail?: string;
        createdAt: string;
      }>;
      systemConfig: {
        activeProvider: 'gemini' | 'openai';
        defaultModel: 'hush-core' | 'hush-mini';
        rateLimitPerMinute: number;
        maintenanceMode: boolean;
      };
    };
    providerStatus: {
      activeProvider: string;
      providers: Array<{ id: string; label: string; configured: boolean }>;
    };
  } | null>(null);
  const [userAnalytics, setUserAnalytics] = useState<{
    totalRequests: number;
    avgLatencyMs: number;
    estimatedTokens: number;
  } | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setPreferredLanguage(profile.preferredLanguage);
      setSkillLevel(profile.skillLevel);
      setCyberCafeName(profile.cyberCafeName || '');
      setDistrict(profile.district || '');
      setPhone(profile.phone || '');
    } else if (sessionUser) {
      setDisplayName(sessionUser.displayName || sessionUser.email || 'HUSH Worker');
    }
  }, [profile, sessionUser]);

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    setErrorMsg(null);

    const loadInitial = async () => {
      try {
        const headers = await getAuthHeaders();
        const [coursesRes, practiceRes, skillsRes] = await Promise.all([
          fetch('/api/courses', { headers }),
          fetch('/api/practice', { headers }),
          fetch('/api/ai/skills', { headers }),
        ]);
        if (coursesRes.ok) {
          const data = (await coursesRes.json()) as { courses: CourseSummary[] };
          setCourses(data.courses || []);
        }
        if (practiceRes.ok) {
          const data = (await practiceRes.json()) as { scenarios: PracticeScenario[] };
          setScenarios(data.scenarios || []);
        }
        if (skillsRes.ok) {
          const data = (await skillsRes.json()) as { skills: SkillSummary[] };
          setSkills(data.skills || []);
        }

        if (sessionUser?.emailVerified) {
          const recs = await fetchUserWorkspaceRecords().catch(() => ({
            certificates: [],
            practiceEvaluations: [],
          }));
          setCertificates(recs.certificates);
          setSavedEvals(recs.practiceEvaluations);

          const analyticsRes = await fetch('/api/analytics', { headers });
          if (analyticsRes.ok) {
            setUserAnalytics(await analyticsRes.json());
          }
          const canFetchAdmin =
            profile?.roleId === 'super_admin' ||
            profile?.roleId === 'admin' ||
            profile?.roleId === 'trainer';
          if (canFetchAdmin) {
            const adminRes = await fetch('/api/admin/overview', { headers });
            if (adminRes.ok) {
              setAdminOverview(await adminRes.json());
            }
          } else {
            setAdminOverview(null);
          }
        }
      } catch {
        // non-fatal
      }
    };
    void loadInitial();
  }, [open, sessionUser, profile?.roleId]);

  if (!open) return null;

  const isElevatedRole =
    profile?.roleId === 'super_admin' ||
    profile?.roleId === 'admin' ||
    profile?.roleId === 'trainer';

  const handleOpenCourse = async (courseId: string) => {
    setErrorMsg(null);
    setQuizResult(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/courses/${courseId}`, { headers });
      if (!res.ok) throw new Error('Failed to load course details.');
      const detail = (await res.json()) as CourseDetail;
      setSelectedCourse(detail);
      setQuizAnswers(detail.quiz.questions.map(() => -1));
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to open course.');
    }
  };

  const handleSubmitQuiz = async () => {
    if (!selectedCourse) return;
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/assessments/submit', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quizId: selectedCourse.quiz.id,
          answers: quizAnswers,
          recipientName:
            displayName || sessionUser?.displayName || 'HUSH Cyber Café Worker',
        }),
      });
      if (!res.ok) throw new Error('Quiz grading failed.');
      const data = (await res.json()) as {
        result: NonNullable<typeof quizResult>;
      };
      setQuizResult(data.result);

      if (sessionUser?.emailVerified) {
        await saveAssessmentResult({
          quizId: selectedCourse.quiz.id,
          courseId: selectedCourse.id,
          score: data.result.score,
          passed: data.result.passed,
          certificate: data.result.certificate
            ? {
                certificateCode: data.result.certificate.certificateCode,
                courseId: selectedCourse.id,
                courseTitle: selectedCourse.title,
                recipientName: data.result.certificate.recipientName,
                score: data.result.score,
              }
            : undefined,
        }).catch(() => undefined);
        if (data.result.certificate) {
          setCertificates((prev) => [
            {
              id: data.result.certificate!.certificateCode,
              courseId: selectedCourse.id,
              courseTitle: selectedCourse.title,
              recipientName: data.result.certificate!.recipientName,
              certificateCode: data.result.certificate!.certificateCode,
              score: data.result.score,
            },
            ...prev,
          ]);
        }
      }
    } catch (e) {
      setErrorMsg(formatFriendlyError(e, 'Unable to submit quiz.'));
    }
  };

  const handleStartScenario = (scenario: PracticeScenario) => {
    setActiveScenario(scenario);
    setPracticeTranscript([{ role: 'customer', text: scenario.openingMessage }]);
    setPracticeEval(null);
    setPracticeInput('');
    setErrorMsg(null);
  };

  const handleSendPracticeTurn = async () => {
    if (!activeScenario || !practiceInput.trim() || practiceBusy) return;
    const workerText = practiceInput.trim();
    const nextTranscript = [
      ...practiceTranscript,
      { role: 'worker' as const, text: workerText },
    ];
    setPracticeTranscript(nextTranscript);
    setPracticeInput('');
    setPracticeBusy(true);
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/practice/turn', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: activeScenario.id,
          transcript: nextTranscript,
        }),
      });
      const data = (await res.json()) as { reply?: string; message?: string };
      if (!res.ok) throw new Error(data.message || 'Practice turn failed.');
      setPracticeTranscript((prev) => [
        ...prev,
        { role: 'customer', text: data.reply || 'Okay, thank you.' },
      ]);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Practice turn error.');
    } finally {
      setPracticeBusy(false);
    }
  };

  const handleEvaluatePractice = async () => {
    if (!activeScenario || practiceBusy) return;
    setPracticeBusy(true);
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/practice/evaluate', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: activeScenario.id,
          transcript: practiceTranscript,
        }),
      });
      const data = (await res.json()) as {
        evaluation?: NonNullable<typeof practiceEval>;
        message?: string;
      };
      if (!res.ok || !data.evaluation) {
        throw new Error(data.message || 'Practice evaluation failed.');
      }
      setPracticeEval(data.evaluation);

      if (sessionUser?.emailVerified) {
        await savePracticeEvaluation({
          scenarioId: activeScenario.id,
          scenarioTitle: activeScenario.title,
          skillId: activeScenario.skillId,
          turnCount: practiceTranscript.length,
          evaluation: data.evaluation,
        }).catch(() => undefined);
      }
    } catch (e) {
      setErrorMsg(formatFriendlyError(e, 'Evaluation failed.'));
    } finally {
      setPracticeBusy(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/documents/generate-pdf', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: pdfKind,
          title: pdfTitle,
          bodyText: pdfBody,
          authorName: pdfAuthor,
          imageDataUrl: pdfKind === 'image_to_pdf' ? pdfImageDataUrl : undefined,
        }),
      });
      const data = (await res.json()) as {
        fileName?: string;
        mimeType?: string;
        base64Pdf?: string;
        byteLength?: number;
        pageCount?: number;
        message?: string;
      };
      if (!res.ok || !data.base64Pdf) {
        throw new Error(data.message || 'PDF generation failed.');
      }

      const link = document.createElement('a');
      link.href = `data:application/pdf;base64,${data.base64Pdf}`;
      link.download = data.fileName || 'hush-document.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setNotice(
        `Generated real PDF "${data.fileName}" (${data.pageCount} page${data.pageCount === 1 ? '' : 's'}, ${Math.round((data.byteLength || 0) / 1024)} KB).`
      );
      if (sessionUser?.emailVerified && data.fileName) {
        await saveFileAssetMetadata({
          fileName: data.fileName,
          mimeType: 'application/pdf',
          sizeBytes: data.byteLength || 1024,
          purpose: pdfKind === 'cv' ? 'cv' : 'pdf_export',
        }).catch(() => undefined);
      }
    } catch (e) {
      setErrorMsg(formatFriendlyError(e, 'PDF generation failed.'));
    } finally {
      setPdfBusy(false);
    }
  };

  const handleOcrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setNotice(null);
    try {
      const headers = await getAuthHeaders();
      let payload: Record<string, string> = {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
      };
      if (file.type.startsWith('image/')) {
        const dataUrl = await new Promise<string>((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result ?? ''));
          r.readAsDataURL(file);
        });
        if (pdfKind === 'image_to_pdf') {
          setPdfImageDataUrl(dataUrl);
          setNotice(`Image "${file.name}" attached for Image-to-PDF conversion.`);
          e.target.value = '';
          return;
        }
        payload.dataUrl = dataUrl;
      } else {
        payload.textContent = await file.text();
      }

      const res = await fetch('/api/documents/extract', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        extractedText?: string;
        detectedLanguage?: string;
        summary?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.message || 'OCR extraction failed.');
      setOcrResult({
        extractedText: data.extractedText || '',
        detectedLanguage: data.detectedLanguage || 'en',
        summary: data.summary || '',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSearchRag = async () => {
    if (!ragQuery.trim()) return;
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/knowledge/search?q=${encodeURIComponent(ragQuery.trim())}`,
        { headers }
      );
      const data = (await res.json()) as { hits?: typeof ragHits };
      setRagHits(data.hits || []);
    } catch {
      setErrorMsg('Knowledge search failed.');
    }
  };

  const handleToggleSkill = async (skillId: string, enabled: boolean) => {
    setErrorMsg(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/skills/${skillId}`, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error('Admin permission required to toggle skills.');
      setSkills((prev) =>
        prev.map((s) => (s.id === skillId ? { ...s, enabled } : s))
      );
      setNotice(`Skill "${skillId}" ${enabled ? 'enabled' : 'disabled'}.`);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to update skill.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionUser?.emailVerified) return;
    setSavingProfile(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateUserProfileSettings({
        displayName,
        preferredLanguage,
        skillLevel,
        cyberCafeName,
        district,
        phone,
      });
      if (profile) {
        onProfileUpdated({
          ...profile,
          displayName,
          preferredLanguage,
          skillLevel,
          cyberCafeName,
          district,
          phone,
        });
      }
      setNotice('Profile saved securely to your HUSH account.');
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Failed to save profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setErrorMsg('Sign-in popup was blocked by the browser. Allow popups for this site and try again.');
        return;
      }
      setErrorMsg(formatFriendlyError(err, 'Google sign-in could not be completed.'));
    }
  };

  const handleGoogleSignOut = async () => {
    setErrorMsg(null);
    setNotice(null);
    try {
      await signOutUser();
      setNotice('Signed out cleanly.');
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Unable to sign out.'));
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'learning', label: 'ICT Courses', icon: <GraduationCap className="h-4 w-4" /> },
    { id: 'practice', label: 'Practice Lab', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'documents', label: 'Docs & RAG', icon: <FileText className="h-4 w-4" /> },
    { id: 'account', label: 'Account', icon: <UserCircle2 className="h-4 w-4" /> },
    { id: 'admin', label: 'Skills & Admin', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hush Workspace Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
    >
      <div className="flex max-h-[90vh] w-full max-w-[880px] flex-col overflow-hidden rounded-3xl border border-[var(--hush-line)] bg-[var(--hush-card)] text-[var(--hush-ink)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hush-line)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[var(--hush-accent)]" />
            <div>
              <h2 className="font-display text-base font-semibold tracking-tight">
                Hush Training & Digital Services Studio
              </h2>
              <p className="text-xs text-[var(--hush-muted)]">
                Rwanda Cyber Café ICT Learning, Practice Mode, Real PDFs & Knowledge RAG
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace studio"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--hush-muted)] transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Workspace sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--hush-line)] bg-[var(--hush-card2)] px-4 py-2.5"
        >
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(t.id);
                  setNotice(null);
                  setErrorMsg(null);
                }}
                className={`flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--hush-accent)] text-white'
                    : 'text-[var(--hush-muted)] hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Feedback banners */}
        {(notice || errorMsg) && (
          <div className="border-b border-[var(--hush-line)] px-5 py-2.5 text-xs">
            {notice && <p className="text-emerald-400">{notice}</p>}
            {errorMsg && <p className="text-rose-400">{errorMsg}</p>}
          </div>
        )}

        {/* Body */}
        <div className="hush-scroll min-h-0 flex-1 overflow-y-auto p-5">
          {/* TAB: LEARNING */}
          {tab === 'learning' && (
            <div className="space-y-4">
              {!selectedCourse ? (
                <>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold">
                      Structured ICT & Digital Services Courses
                    </h3>
                    {certificates.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-400">
                        <Award className="h-3.5 w-3.5" />
                        {certificates.length} Earned Certificate
                        {certificates.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {courses.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-md bg-[var(--hush-accent)]/15 px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--hush-accent-soft)]">
                              {c.level}
                            </span>
                            <span className="text-[11px] text-[var(--hush-muted)]">
                              {c.lessonCount} lesson{c.lessonCount === 1 ? '' : 's'}
                            </span>
                          </div>
                          <h4 className="mt-2 font-display text-sm font-semibold">
                            {c.title}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--hush-muted)]">
                            {c.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleOpenCourse(c.id)}
                          className="mt-4 flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[var(--hush-btn)] px-3 py-2 text-xs font-medium text-[var(--hush-ink)] hover:opacity-90"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Open Lessons & Quiz</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  {certificates.length > 0 && (
                    <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4">
                      <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-[var(--hush-muted)]">
                        Saved Certificates
                      </h4>
                      <div className="mt-2 space-y-2">
                        {certificates.map((cert) => (
                          <div
                            key={cert.id}
                            className="flex items-center justify-between rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-medium">{cert.courseTitle}</p>
                              <p className="text-[var(--hush-muted)]">
                                {cert.recipientName} · Code: {cert.certificateCode}
                              </p>
                            </div>
                            <span className="font-semibold text-emerald-400">
                              {cert.score}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSelectedCourse(null)}
                      className="rounded-lg bg-[var(--hush-btn)] px-3 py-1.5 text-xs font-medium hover:opacity-90"
                    >
                      ← Back to Courses
                    </button>
                    <span className="text-xs uppercase text-[var(--hush-muted)]">
                      {selectedCourse.level}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-semibold">
                    {selectedCourse.title}
                  </h3>

                  {selectedCourse.lessons.map((lesson) => (
                    <div
                      key={lesson.id}
                      className="space-y-2.5 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4 text-xs leading-relaxed"
                    >
                      <h4 className="font-display text-sm font-semibold text-[var(--hush-ink)]">
                        Lesson {lesson.orderIndex}: {lesson.title}
                      </h4>
                      <p className="text-[var(--hush-muted)]">{lesson.explanation}</p>
                      <div>
                        <p className="font-semibold text-[var(--hush-ink)]">Objectives</p>
                        <ul className="mt-1 list-disc pl-4 text-[var(--hush-muted)]">
                          {lesson.objectives.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-[var(--hush-ink)]">
                          Step-by-Step Guide
                        </p>
                        <ol className="mt-1 list-decimal pl-4 text-[var(--hush-muted)]">
                          {lesson.steps.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ol>
                      </div>
                      <p>
                        <span className="font-semibold">Practical Demo: </span>
                        <span className="text-[var(--hush-muted)]">{lesson.practicalDemo}</span>
                      </p>
                      <p>
                        <span className="font-semibold">Real-World Cyber Café Example: </span>
                        <span className="text-[var(--hush-muted)]">{lesson.realWorldExample}</span>
                      </p>
                      <p>
                        <span className="font-semibold">Exercise: </span>
                        <span className="text-[var(--hush-muted)]">{lesson.exercise}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onUsePromptInChat(
                            `Coach me through Lesson "${lesson.title}" with a quick interactive practice exercise.`
                          );
                          onClose();
                        }}
                        className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[var(--hush-accent)]/15 px-2.5 py-1.5 font-medium text-[var(--hush-accent-soft)] hover:bg-[var(--hush-accent)]/25"
                      >
                        Practice this lesson with Hush AI →
                      </button>
                    </div>
                  ))}

                  {/* Quiz */}
                  <div className="space-y-3 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-4">
                    <h4 className="font-display text-sm font-semibold">
                      {selectedCourse.quiz.title} (Pass: {selectedCourse.quiz.passingScore}%)
                    </h4>
                    {selectedCourse.quiz.questions.map((q, qIdx) => (
                      <div key={q.id} className="space-y-1.5 text-xs">
                        <p className="font-medium">
                          {qIdx + 1}. {q.prompt}
                        </p>
                        <div className="space-y-1">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={opt}
                              className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-2"
                            >
                              <input
                                type="radio"
                                name={`q-${q.id}`}
                                checked={quizAnswers[qIdx] === optIdx}
                                onChange={() =>
                                  setQuizAnswers((prev) =>
                                    prev.map((v, i) => (i === qIdx ? optIdx : v))
                                  )
                                }
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => void handleSubmitQuiz()}
                      className="min-h-[40px] rounded-xl bg-[var(--hush-accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-95"
                    >
                      Grade Quiz & Issue Certificate
                    </button>

                    {quizResult && (
                      <div className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-3 text-xs">
                        <p className="font-semibold">
                          Score: {quizResult.score}% —{' '}
                          <span
                            className={
                              quizResult.passed ? 'text-emerald-400' : 'text-amber-400'
                            }
                          >
                            {quizResult.passed ? 'Passed!' : 'Keep practicing'}
                          </span>
                        </p>
                        {quizResult.certificate && (
                          <p className="mt-1 text-emerald-400">
                            Certificate Issued: {quizResult.certificate.certificateCode} for{' '}
                            {quizResult.certificate.recipientName}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: PRACTICE MODE */}
          {tab === 'practice' && (
            <div className="space-y-4">
              {!activeScenario ? (
                <>
                  <div className="rounded-2xl border border-[var(--hush-accent)]/30 bg-[var(--hush-accent)]/10 p-3.5 text-xs">
                    <p className="font-semibold text-[var(--hush-ink)]">
                      Virtual Cyber Café Simulator (Sandboxed)
                    </p>
                    <p className="mt-1 text-[var(--hush-muted)]">
                      Practice assisting Rwandan customers without accessing real IremboGov,
                      RRA, or Gmail accounts. HUSH scores accuracy, procedure, communication,
                      and data privacy.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {scenarios.map((sc) => (
                      <div
                        key={sc.id}
                        className="flex flex-col justify-between rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4 text-xs"
                      >
                        <div>
                          <h4 className="font-display text-sm font-semibold">{sc.title}</h4>
                          <p className="mt-1 text-[var(--hush-muted)]">
                            {sc.customerPersona}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStartScenario(sc)}
                          className="mt-3 min-h-[38px] rounded-xl bg-[var(--hush-btn)] px-3 py-2 font-medium text-[var(--hush-ink)] hover:opacity-90"
                        >
                          Start Customer Simulation
                        </button>
                      </div>
                    ))}
                  </div>

                  {savedEvals.length > 0 && (
                    <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4 text-xs">
                      <h4 className="font-semibold">Recent Saved Evaluations</h4>
                      <div className="mt-2 space-y-2">
                        {savedEvals.map((ev) => (
                          <div
                            key={ev.id}
                            className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-2.5"
                          >
                            <p className="font-semibold text-emerald-400">
                              Overall {ev.overallScore}% (Privacy {ev.privacyScore}%)
                            </p>
                            <p className="mt-1 text-[var(--hush-muted)]">{ev.feedback}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setActiveScenario(null)}
                      className="rounded-lg bg-[var(--hush-btn)] px-3 py-1.5 font-medium"
                    >
                      ← Choose Another Scenario
                    </button>
                    <button
                      type="button"
                      disabled={practiceBusy}
                      onClick={() => void handleEvaluatePractice()}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Finish & Evaluate Performance
                    </button>
                  </div>

                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    {activeScenario.isolationNotice}
                  </div>

                  <div className="space-y-2 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3.5">
                    {practiceTranscript.map((turn, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-3 py-2 ${
                          turn.role === 'worker'
                            ? 'ml-8 bg-[var(--hush-bubble)]'
                            : 'mr-8 border border-[var(--hush-line)] bg-[var(--hush-card2)]'
                        }`}
                      >
                        <p className="mb-0.5 text-[10px] font-semibold uppercase text-[var(--hush-muted)]">
                          {turn.role === 'worker' ? 'You (Cyber Café Worker)' : 'Virtual Customer'}
                        </p>
                        <p>{turn.text}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={practiceInput}
                      onChange={(e) => setPracticeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSendPracticeTurn();
                      }}
                      placeholder="Reply to the customer step by step..."
                      aria-label="Practice worker reply"
                      className="flex-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3.5 py-2 text-xs text-[var(--hush-ink)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={practiceBusy || !practiceInput.trim()}
                      onClick={() => void handleSendPracticeTurn()}
                      className="rounded-xl bg-[var(--hush-accent)] px-4 py-2 font-medium text-white disabled:opacity-50"
                    >
                      {practiceBusy ? 'Thinking...' : 'Send'}
                    </button>
                  </div>

                  {practiceEval && (
                    <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-[var(--hush-card2)] p-4">
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-300">
                          Overall: {practiceEval.overallScore}%
                        </span>
                        <span className="rounded-lg bg-[var(--hush-btn)] px-2.5 py-1">
                          Accuracy: {practiceEval.accuracyScore}%
                        </span>
                        <span className="rounded-lg bg-[var(--hush-btn)] px-2.5 py-1">
                          Procedure: {practiceEval.procedureScore}%
                        </span>
                        <span className="rounded-lg bg-[var(--hush-btn)] px-2.5 py-1">
                          Communication: {practiceEval.communicationScore}%
                        </span>
                        <span className="rounded-lg bg-[var(--hush-btn)] px-2.5 py-1">
                          Privacy: {practiceEval.privacyScore}%
                        </span>
                      </div>
                      <p className="text-[var(--hush-ink)]">{practiceEval.feedback}</p>
                      <ul className="list-disc pl-4 text-[var(--hush-muted)]">
                        {practiceEval.recommendations.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB: DOCUMENTS & RAG */}
          {tab === 'documents' && (
            <div className="space-y-5 text-xs">
              <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4">
                <h3 className="font-display text-sm font-semibold">
                  Real PDF & CV Generator (Download Print-Ready A4 PDF)
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <select
                    aria-label="Document template kind"
                    value={pdfKind}
                    onChange={(e) =>
                      setPdfKind(e.target.value as typeof pdfKind)
                    }
                    className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                  >
                    <option value="cv">Professional CV (PDF)</option>
                    <option value="cover_letter">Cover Letter (PDF)</option>
                    <option value="official_letter">Official Letter (PDF)</option>
                    <option value="business_doc">Business Document (PDF)</option>
                    <option value="image_to_pdf">Image to PDF Converter</option>
                  </select>
                  <input
                    type="text"
                    value={pdfTitle}
                    onChange={(e) => setPdfTitle(e.target.value)}
                    placeholder="Document title"
                    aria-label="PDF document title"
                    className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                  />
                  <input
                    type="text"
                    value={pdfAuthor}
                    onChange={(e) => setPdfAuthor(e.target.value)}
                    placeholder="Prepared for (optional)"
                    aria-label="Prepared for"
                    className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                  />
                </div>
                {pdfKind !== 'image_to_pdf' ? (
                  <textarea
                    rows={5}
                    value={pdfBody}
                    onChange={(e) => setPdfBody(e.target.value)}
                    aria-label="PDF document content"
                    className="mt-2.5 w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3 text-[var(--hush-ink)]"
                  />
                ) : (
                  <p className="mt-2 text-[var(--hush-muted)]">
                    Use the upload button below to select a PNG or JPG image, then click
                    Generate & Download PDF.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={() => void handleGeneratePdf()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--hush-accent)] px-4 py-2 font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{pdfBusy ? 'Building PDF...' : 'Generate & Download PDF'}</span>
                  </button>
                  <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--hush-btn)] px-3.5 py-2 font-medium hover:opacity-90">
                    <Upload className="h-3.5 w-3.5" />
                    <span>
                      {pdfKind === 'image_to_pdf'
                        ? 'Choose PNG/JPG Image'
                        : 'Run OCR on Image / Text'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.txt,.md,.csv,.json"
                      className="hidden"
                      onChange={handleOcrFileChange}
                    />
                  </label>
                </div>

                {ocrResult && (
                  <div className="mt-3 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3">
                    <p className="font-semibold text-emerald-400">
                      {ocrResult.summary} (Lang: {ocrResult.detectedLanguage.toUpperCase()})
                    </p>
                    <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap text-[11px] text-[var(--hush-ink)]">
                      {ocrResult.extractedText}
                    </pre>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4">
                <h3 className="font-display text-sm font-semibold">
                  Verified Rwanda Digital Service Knowledge Search (RAG)
                </h3>
                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    placeholder="Search Irembo, RRA, MIFOTRA, IECMS, Kashempuruza..."
                    aria-label="Search knowledge base"
                    className="flex-1 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearchRag()}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--hush-btn)] px-3.5 py-2 font-medium"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Search</span>
                  </button>
                </div>
                {ragHits.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {ragHits.map((h) => (
                      <div
                        key={h.chunkId}
                        className="rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{h.title}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              h.verified
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {h.verified ? 'Verified' : 'Needs Review'}
                          </span>
                        </div>
                        <p className="mt-1 text-[var(--hush-muted)]">{h.snippet}</p>
                        {h.sourceUrl && (
                          <a
                            href={h.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-block text-[var(--hush-accent-soft)] underline"
                          >
                            {h.sourceUrl}
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: ACCOUNT */}
          {tab === 'account' && (
            <div className="space-y-4 text-xs">
              {!isGoogleOAuthConfigured ? (
                <p className="text-[var(--hush-muted)]">
                  Google OAuth is not configured for this workspace. Set the Google Client ID and OAuth credentials.
                </p>
              ) : !sessionUser ? (
                <div className="mx-auto w-full max-w-xl rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-5 text-center sm:p-7">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)]">
                    <ShieldCheck className="h-6 w-6 text-[var(--hush-accent)]" />
                  </div>
                  <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--hush-accent-soft)]">
                    Secure account access
                  </p>
                  <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-[var(--hush-ink)]">
                    Welcome to HUSH
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--hush-muted)]">
                    Sign in with Google to sync your progress, certificates and workspace securely across your devices.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    className="mt-5 inline-flex min-h-[44px] w-full max-w-xs items-center justify-center gap-2.5 rounded-xl bg-[var(--hush-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--hush-on-accent)] shadow-sm transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hush-accent)]"
                  >
                    <img src="https://www.gstatic.com/images/branding/product/1x/googleg_32dp.png" alt="" aria-hidden="true" className="h-4 w-4 rounded-sm bg-white p-[1px]" />
                    <span>Continue with Google</span>
                  </button>
                  <p className="mt-3 text-[11px] text-[var(--hush-muted)]">
                    Your Google password is never shared with HUSH.
                  </p>
                  {errorMsg && (
                    <p role="alert" className="mx-auto mt-4 max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                      {errorMsg}
                    </p>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSaveProfile}
                  className="space-y-3 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hush-line)] pb-3">
                    <div>
                      <p className="font-semibold text-sm">{sessionUser.email}</p>
                      <p className="text-[var(--hush-muted)]">
                        Role:{' '}
                        <span className="font-medium text-[var(--hush-accent-soft)]">
                          {profile?.roleId || 'cyber_cafe_worker'}
                        </span>{' '}
                        · Status: {profile?.accountStatus || 'active'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignOut()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--hush-btn)] px-3 py-1.5 font-medium text-rose-300 hover:opacity-90"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">Display Name</span>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">Preferred Language</span>
                      <select
                        value={preferredLanguage}
                        onChange={(e) =>
                          setPreferredLanguage(e.target.value as 'en' | 'rw' | 'fr')
                        }
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      >
                        <option value="en">English</option>
                        <option value="rw">Kinyarwanda</option>
                        <option value="fr">Français</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">Skill Level</span>
                      <select
                        value={skillLevel}
                        onChange={(e) =>
                          setSkillLevel(
                            e.target.value as 'beginner' | 'intermediate' | 'advanced'
                          )
                        }
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      >
                        <option value="beginner">Beginner</option>
                        <option value="intermediate">Intermediate</option>
                        <option value="advanced">Advanced</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">Cyber Café Name</span>
                      <input
                        type="text"
                        value={cyberCafeName}
                        onChange={(e) => setCyberCafeName(e.target.value)}
                        placeholder="Optional"
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">District</span>
                      <input
                        type="text"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder="e.g., Nyarugenge"
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[var(--hush-muted)]">Phone</span>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+250..."
                        className="w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-2 text-[var(--hush-ink)]"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="min-h-[38px] rounded-xl bg-[var(--hush-accent)] px-4 py-2 font-medium text-white hover:opacity-95 disabled:opacity-50"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile Settings'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB: SKILLS & ADMIN */}
          {tab === 'admin' && (
            <div className="space-y-4 text-xs">
              {userAnalytics && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-3">
                    <p className="text-[var(--hush-muted)]">AI Requests</p>
                    <p className="mt-1 font-display text-lg font-semibold">
                      {adminOverview?.monitoring.totalRequests ?? userAnalytics.totalRequests}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-3">
                    <p className="text-[var(--hush-muted)]">Avg Latency</p>
                    <p className="mt-1 font-display text-lg font-semibold">
                      {adminOverview?.monitoring.avgLatencyMs ?? userAnalytics.avgLatencyMs} ms
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-3">
                    <p className="text-[var(--hush-muted)]">Est. Tokens</p>
                    <p className="mt-1 font-display text-lg font-semibold">
                      {adminOverview?.monitoring.estimatedTokens ?? userAnalytics.estimatedTokens}
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4">
                <h3 className="font-display text-sm font-semibold">
                  {skills.length} Modular HUSH Skills Registry
                </h3>
                <div className="mt-3 space-y-2">
                  {skills.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3"
                    >
                      <div>
                        <p className="font-semibold">
                          {s.code} · {s.name}{' '}
                          <span className="text-[10px] text-[var(--hush-muted)]">
                            v{s.version}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[var(--hush-muted)]">{s.description}</p>
                      </div>
                      {isElevatedRole ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleSkill(s.id, !s.enabled)}
                          className={`shrink-0 rounded-lg px-2.5 py-1 font-medium ${
                            s.enabled
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {s.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {s.enabled ? 'Active' : 'Paused'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {adminOverview && (
                <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4">
                  <h4 className="font-display text-sm font-semibold">
                    Recent Security & Platform Audit Logs
                  </h4>
                  <div className="mt-2 space-y-1.5">
                    {adminOverview.monitoring.recentAudits.slice(0, 8).map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between rounded-lg bg-[var(--hush-bg)] px-2.5 py-1.5 text-[11px]"
                      >
                        <span>
                          {a.action} ·{' '}
                          <span className="text-[var(--hush-muted)]">{a.detail}</span>
                        </span>
                        <span className="text-emerald-400">{a.outcome}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
