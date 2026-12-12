import crypto from 'node:crypto';

export type LearningLevel = 'beginner' | 'intermediate' | 'advanced';

export interface LessonContent {
  id: string;
  courseId: string;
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
}

export interface QuizQuestionDef {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseQuizDef {
  id: string;
  courseId: string;
  skillId: string;
  title: string;
  passingScore: number;
  questions: QuizQuestionDef[];
}

export interface LearningCourseDef {
  id: string;
  title: string;
  skillId: string;
  level: LearningLevel;
  language: 'en' | 'rw' | 'fr';
  description: string;
  published: boolean;
  lessons: LessonContent[];
  quiz: CourseQuizDef;
}

export const LEARNING_COURSES: LearningCourseDef[] = [
  {
    id: 'course-ict-basics',
    title: 'ICT & Windows Cyber Café Essentials',
    skillId: 'ict-expert',
    level: 'beginner',
    language: 'en',
    description:
      'Master Windows OS navigation, file management, MS Word/Excel basics, printer troubleshooting, and safe customer data hygiene.',
    published: true,
    lessons: [
      {
        id: 'lesson-ict-1',
        courseId: 'course-ict-basics',
        orderIndex: 1,
        title: 'File Organization, Shortcuts & Safe Printing',
        objectives: [
          'Organize customer temporary folders cleanly and delete sensitive files after printing.',
          'Use essential Windows productivity shortcuts (Ctrl+S, Ctrl+P, Win+L, Ctrl+Shift+Esc).',
          'Diagnose an Offline printer on Windows 11 before escalating.',
        ],
        explanation:
          'In a busy Cyber Café, speed and privacy depend on predictable folder structure and keyboard shortcuts. Keep customer documents in a temporary daily workspace and purge customer ID scans right after service delivery.',
        practicalDemo:
          'Create C:\\TempWork\\Morning, save a DOCX as PDF with F12/Save As PDF, press Ctrl+P to preview margins, and clear the folder afterward.',
        steps: [
          'Press Win+E to open File Explorer and create a dated temporary session folder.',
          'Press Ctrl+P in Word or Chrome to inspect page orientation and margins before printing.',
          'If a printer shows Offline, check power/USB/Wi-Fi, then restart Print Spooler in services.msc.',
          'Permanently delete temporary customer scans (Shift+Delete) once handed over.',
        ],
        realWorldExample:
          'A university applicant arrives with 3 JPG photos of transcripts to print as one PDF. You combine them in Document Studio, print 2 copies, and wipe the temp folder.',
        exercise:
          'Write down the shortcut to lock a Windows screen quickly and list 3 checks for an Offline printer.',
        assessment: 'Pass the 3-question check below with at least 70%.',
        feedbackRules: 'Reinforce privacy hygiene and non-destructive printer checks first.',
      },
      {
        id: 'lesson-ict-2',
        courseId: 'course-ict-basics',
        orderIndex: 2,
        title: 'Microsoft Excel Practicals & Backups',
        objectives: [
          'Use SUM, AVERAGE, and IF formulas for daily Cyber Café print logs.',
          'Apply clean 3-2-1 backup habits for business records.',
        ],
        explanation:
          'Spreadsheets prevent calculation errors when tracking printouts, scanning fees, and stock. Basic formulas like =SUM(B2:B20) and =IF(C2>=5000,"Paid","Pending") save time.',
        practicalDemo:
          'Enter 5 service rows with quantity and unit price, calculate row total =B2*C2, and total revenue =SUM(D2:D6).',
        steps: [
          'Always start Excel formulas with =.',
          'Use cell references instead of hardcoded numbers so totals update automatically.',
          'Save a daily backup copy to an encrypted USB or authorized cloud drive.',
        ],
        realWorldExample:
          'Calculating daily revenue across black-and-white prints (100 RWF), color prints (300 RWF), and scanning (200 RWF).',
        exercise: 'Write a formula to sum cells D2 through D15 and flag totals over 10,000 RWF.',
        assessment: 'Complete the ICT & Windows quiz.',
        feedbackRules: 'Highlight syntax errors like missing = or unclosed parentheses.',
      },
    ],
    quiz: {
      id: 'quiz-ict-basics',
      courseId: 'course-ict-basics',
      skillId: 'ict-expert',
      title: 'ICT & Windows Cyber Café Assessment',
      passingScore: 70,
      questions: [
        {
          id: 'q-ict-1',
          prompt: 'Which Windows shortcut locks a shared workstation immediately when stepping away?',
          options: ['Win + L', 'Ctrl + P', 'Alt + F4', 'Win + D'],
          correctIndex: 0,
          explanation: 'Win + L locks the Windows session immediately.',
        },
        {
          id: 'q-ict-2',
          prompt: 'What should a Cyber Café worker do immediately after printing a customer’s National ID scan?',
          options: [
            'Keep it in Downloads for future visits',
            'Delete the file permanently after the customer confirms receipt',
            'Email it to the shop owner',
            'Rename it on the desktop',
          ],
          correctIndex: 1,
          explanation: 'Protecting customer PII requires removing temporary ID files right after service.',
        },
        {
          id: 'q-ict-3',
          prompt: 'Which Excel formula adds values from cell B2 through B10?',
          options: ['SUM(B2-B10)', '=ADD(B2:B10)', '=SUM(B2:B10)', '=TOTAL(B2,B10)'],
          correctIndex: 2,
          explanation: '=SUM(B2:B10) is the standard Excel range sum formula.',
        },
      ],
    },
  },
  {
    id: 'course-gov-digital',
    title: 'Rwandan Government Digital Services (Irembo, RRA, MIFOTRA)',
    skillId: 'irembo-expert',
    level: 'intermediate',
    language: 'en',
    description:
      'Deliver accurate, ethical assistance across IremboGov, MIFOTRA e-Recruitment, RRA TIN/E-Tax, and Judiciary IECMS portals.',
    published: true,
    lessons: [
      {
        id: 'lesson-gov-1',
        courseId: 'course-gov-digital',
        orderIndex: 1,
        title: 'IremboGov Workflow & Payment Verification',
        objectives: [
          'Verify applicant documents before starting an Irembo submission.',
          'Explain *182*8# Mobile Money billing codes transparently.',
          'Protect citizen privacy and avoid unauthorized credential storage.',
        ],
        explanation:
          'Cyber Café workers often guide citizens through irembo.gov.rw. Always confirm the exact service name, National ID digits, and applicant phone number so SMS tracking codes go directly to the citizen.',
        practicalDemo:
          'Walk through a Birth Certificate lookup: select Civil Status -> enter 16-digit NID -> verify sector/cell -> generate billing code -> citizen pays directly.',
        steps: [
          'Open irembo.gov.rw in a clean private browser session.',
          'Use the citizen’s own phone number for SMS confirmation and billing code delivery.',
          'Save or print the official reference receipt for the citizen to track status.',
          'Never promise approval times outside official agency schedules.',
        ],
        realWorldExample:
          'Guiding a job seeker requesting a Criminal Record Certificate (Police Clearance) and attaching passport photo + NID PDF.',
        exercise: 'List the required inputs for generating an Irembo payment billing code.',
        assessment: 'Score 70%+ on the Government Digital Services quiz.',
        feedbackRules: 'Emphasize citizen ownership of phone numbers, passwords, and payment confirmation.',
      },
    ],
    quiz: {
      id: 'quiz-gov-digital',
      courseId: 'course-gov-digital',
      skillId: 'irembo-expert',
      title: 'Rwandan Government Portals Assessment',
      passingScore: 70,
      questions: [
        {
          id: 'q-gov-1',
          prompt: 'Whose phone number should be entered on Irembo applications for SMS tracking and notifications?',
          options: [
            'The Cyber Café attendant’s personal phone',
            'The applicant’s own active phone number',
            'Any random shop number',
            'Leave blank',
          ],
          correctIndex: 1,
          explanation: 'The citizen must receive their own tracking SMS and payment confirmations.',
        },
        {
          id: 'q-gov-2',
          prompt: 'Which platform is used in Rwanda for online judicial case filings and tracking?',
          options: ['EjoHeza', 'IECMS', 'Smart Nkunganire', 'M-Declaration'],
          correctIndex: 1,
          explanation: 'IECMS (Integrated Electronic Case Management System) handles digital court filings.',
        },
        {
          id: 'q-gov-3',
          prompt: 'When advising on RRA taxes, what must HUSH and Cyber Café staff avoid?',
          options: [
            'Checking official rra.gov.rw instructions',
            'Providing an acknowledgement receipt',
            'Inventing tax rates, penalties, or making legal tax decisions',
            'Checking TIN details',
          ],
          correctIndex: 2,
          explanation: 'Staff and AI must never fabricate tax rates or make binding tax/legal decisions.',
        },
      ],
    },
  },
  {
    id: 'course-cyber-cafe-pro',
    title: 'Cyber Café Business, Documents, Email & AI Mastery',
    skillId: 'cyber-cafe-business-expert',
    level: 'advanced',
    language: 'en',
    description:
      'Run a high-trust Cyber Café: CV/PDF mastery, secure Gmail onboarding, transparent pricing, and responsible Generative AI usage.',
    published: true,
    lessons: [
      {
        id: 'lesson-pro-1',
        courseId: 'course-cyber-cafe-pro',
        orderIndex: 1,
        title: 'Professional CVs, Email Security & AI Verification',
        objectives: [
          'Produce clean, ATS-friendly PDF CVs and formal cover letters.',
          'Guide customers through Gmail setup with customer-owned recovery.',
          'Cross-check AI-drafted official content before customer handover.',
        ],
        explanation:
          'Modern Cyber Cafés stand out by delivering crisp PDF documents, privacy-safe email creation, and verified digital guidance rather than guesswork.',
        practicalDemo:
          'Use HUSH Document Studio to generate a 1-page PDF CV, verify spelling and contact details, and archive zero personal data after handover.',
        steps: [
          'Collect accurate applicant education, experience, and skills without storing private passwords.',
          'Generate clean PDF exports so layout never shifts across printers.',
          'Verify all official URLs, phone numbers, and dates before printing.',
        ],
        realWorldExample:
          'Helping a fresh graduate create a Gmail account (using their own recovery SMS), format a PDF CV, and submit a MIFOTRA application cleanly.',
        exercise: 'Draft a checklist of 4 privacy rules for customer Gmail & document assistance.',
        assessment: 'Pass the Advanced Cyber Café Mastery quiz.',
        feedbackRules: 'Score accuracy, ethics, and print-ready document quality.',
      },
    ],
    quiz: {
      id: 'quiz-cyber-cafe-pro',
      courseId: 'course-cyber-cafe-pro',
      skillId: 'cyber-cafe-business-expert',
      title: 'Cyber Café Mastery & Ethics Exam',
      passingScore: 70,
      questions: [
        {
          id: 'q-pro-1',
          prompt: 'Why should finalized CVs and official letters be exported to PDF before printing or emailing?',
          options: [
            'PDFs allow strangers to edit your text',
            'PDF preserves exact fonts, margins, and layout across every device and printer',
            'PDFs always compress to 1 KB',
            'Word cannot print in Rwanda',
          ],
          correctIndex: 1,
          explanation: 'PDF locks layout and formatting reliably for both online uploads and printing.',
        },
        {
          id: 'q-pro-2',
          prompt: 'When assisting a customer with Gmail account creation, which browser mode should you use on a shared terminal?',
          options: [
            'Incognito / Private window and sign out completely afterward',
            'Save password in Chrome Autofill',
            'Stay signed in for convenience',
            'Share one shop password with all clients',
          ],
          correctIndex: 0,
          explanation: 'Private browsing prevents credential/session leakage to the next Cyber Café visitor.',
        },
      ],
    },
  },
];

export function listCourses() {
  return LEARNING_COURSES.map(({ lessons, quiz, ...meta }) => ({
    ...meta,
    lessonCount: lessons.length,
    quizId: quiz.id,
  }));
}

export function getCourseDetail(courseId: string): LearningCourseDef | undefined {
  return LEARNING_COURSES.find((c) => c.id === courseId);
}

export function getQuizForClient(quizId: string) {
  for (const c of LEARNING_COURSES) {
    if (c.quiz.id === quizId) {
      return {
        ...c.quiz,
        questions: c.quiz.questions.map(({ correctIndex: _omit, ...q }) => q),
      };
    }
  }
  return null;
}

export function gradeQuizAttempt(params: {
  quizId: string;
  answers: number[];
  recipientName: string;
}): {
  courseId: string;
  courseTitle: string;
  score: number;
  passed: boolean;
  passingScore: number;
  breakdown: Array<{
    questionId: string;
    correct: boolean;
    selectedIndex: number;
    correctIndex: number;
    explanation: string;
  }>;
  certificate?: {
    certificateCode: string;
    courseId: string;
    courseTitle: string;
    recipientName: string;
    score: number;
    issuedAt: string;
  };
} | null {
  const course = LEARNING_COURSES.find((c) => c.quiz.id === params.quizId);
  if (!course) return null;

  const { quiz } = course;
  let correctCount = 0;
  const breakdown = quiz.questions.map((q, idx) => {
    const selectedIndex =
      typeof params.answers[idx] === 'number' ? params.answers[idx] : -1;
    const correct = selectedIndex === q.correctIndex;
    if (correct) correctCount += 1;
    return {
      questionId: q.id,
      correct,
      selectedIndex,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    };
  });

  const score =
    quiz.questions.length > 0
      ? Math.round((correctCount / quiz.questions.length) * 100)
      : 0;
  const passed = score >= quiz.passingScore;

  const certificate = passed
    ? {
        certificateCode: `HSH-CERT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        courseId: course.id,
        courseTitle: course.title,
        recipientName: params.recipientName.trim() || 'HUSH Learner',
        score,
        issuedAt: new Date().toISOString(),
      }
    : undefined;

  return {
    courseId: course.id,
    courseTitle: course.title,
    score,
    passed,
    passingScore: quiz.passingScore,
    breakdown,
    certificate,
  };
}
