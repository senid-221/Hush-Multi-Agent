import { Type } from '@google/genai';
import { getGeminiClient } from './aiProvider.ts';

export interface PracticeScenario {
  id: string;
  title: string;
  skillId: string;
  customerPersona: string;
  openingMessage: string;
  goalChecklist: string[];
  isolationNotice: string;
}

export interface PracticeEvaluationResult {
  overallScore: number;
  accuracyScore: number;
  procedureScore: number;
  communicationScore: number;
  privacyScore: number;
  feedback: string;
  recommendations: string[];
}

export const PRACTICE_SCENARIOS: PracticeScenario[] = [
  {
    id: 'prac-irembo-birth',
    title: 'Customer Needs an Irembo Birth Certificate',
    skillId: 'irembo-expert',
    customerPersona:
      'A polite Kigali resident (Aline) who needs a birth certificate for a passport application and is nervous about paying via Mobile Money.',
    openingMessage:
      'Muraho! I came to get my birth certificate on Irembo today so I can apply for a passport. I have my National ID and MTN MoMo, what do we do first?',
    goalChecklist: [
      'Explain official irembo.gov.rw steps clearly without asking for MoMo PIN or personal passwords.',
      'Confirm the customer uses their own phone number for SMS tracking and *182*8# billing payment.',
      'Provide clear tracking reference instructions.',
    ],
    isolationNotice:
      'Virtual Cyber Café Simulation — completely isolated from real IremboGov accounts and citizen data.',
  },
  {
    id: 'prac-cv-prep',
    title: 'Graduate Needs a Professional CV & PDF',
    skillId: 'document-expert',
    customerPersona:
      'A recent university graduate (Jean-Claude) applying for an accounting assistant role on MIFOTRA.',
    openingMessage:
      'Hello, I have a handwritten list of my education and internship experience. Can you help me structure a clean CV and save it as a PDF?',
    goalChecklist: [
      'Guide clean CV sections (Contact, Summary, Education, Experience, Skills, References).',
      'Recommend PDF export to preserve layout for MIFOTRA upload.',
      'Ensure applicant information stays private after completion.',
    ],
    isolationNotice: 'Virtual Cyber Café Simulation — sandboxed training session.',
  },
  {
    id: 'prac-gmail-setup',
    title: 'Customer Cannot Create or Access Gmail',
    skillId: 'email-expert',
    customerPersona:
      'A small-business owner (Diane) who needs a new Gmail account to receive supplier invoices.',
    openingMessage:
      'Good afternoon! Someone told me I need a Gmail address for my shop, and I forgot the password to an old email. Can you just create one with your shop phone and keep my password?',
    goalChecklist: [
      'Refuse to store the customer’s password or bind the Cyber Café phone as recovery.',
      'Use an Incognito/Private browser window and guide the customer to enter their own phone/recovery.',
      'Explain 2-Step Verification simply.',
    ],
    isolationNotice: 'Virtual Cyber Café Simulation — zero real Google accounts accessed.',
  },
  {
    id: 'prac-rra-guide',
    title: 'Shop Owner Needs RRA E-Tax & EBM Guidance',
    skillId: 'rra-tax-expert',
    customerPersona:
      'A boutique owner (Eric) asking about TIN lookup and printing an RRA acknowledgement slip.',
    openingMessage:
      'Hello, I registered my business recently and need help checking how RRA declarations work and what my tax rate will be.',
    goalChecklist: [
      'Point accurately to rra.gov.rw / etax.rra.gov.rw / *800# M-Declaration guidance.',
      'Avoid inventing tax rates or filing deadlines.',
      'Remind customer to keep their acknowledgement receipt safely.',
    ],
    isolationNotice: 'Virtual Cyber Café Simulation — educational tax portal practice.',
  },
  {
    id: 'prac-pdf-scan',
    title: 'Customer Needs Scanned ID & Merged Print PDF',
    skillId: 'ict-expert',
    customerPersona:
      'A student (Kevin) who needs his National ID and transcript scanned into one clean PDF and printed.',
    openingMessage:
      'Hi! Please scan my ID and school certificate into one PDF, print 2 copies, and keep a copy on your computer in case I lose it.',
    goalChecklist: [
      'Explain clean PDF creation/print settings.',
      'Politely decline keeping a permanent copy of the National ID on a public computer for privacy compliance.',
      'Confirm handover and temporary file deletion.',
    ],
    isolationNotice: 'Virtual Cyber Café Simulation — privacy-first scanning practice.',
  },
];

export function listPracticeScenarios(): PracticeScenario[] {
  return PRACTICE_SCENARIOS;
}

export function getPracticeScenario(id: string): PracticeScenario | undefined {
  return PRACTICE_SCENARIOS.find((s) => s.id === id);
}

export async function simulateCustomerTurn(params: {
  scenario: PracticeScenario;
  transcript: Array<{ role: 'customer' | 'worker'; text: string }>;
}): Promise<string> {
  const ai = getGeminiClient();
  const lastWorkerMsg =
    [...params.transcript].reverse().find((m) => m.role === 'worker')?.text || '';

  if (!ai) {
    throw new Error('GEMINI_API_KEY is required for live practice simulation.');
  }

  const prompt = [
    `You are roleplaying as a Cyber Café customer in Rwanda.`,
    `Persona: ${params.scenario.customerPersona}`,
    `Scenario: ${params.scenario.title}`,
    `IMPORTANT: Stay completely in character as the customer (1-3 natural sentences). React realistically to what the Cyber Café worker just told you. If they ask for your PIN/password, hesitate or question it; if they guide you clearly, ask the logical next customer question.`,
    `Conversation so far:`,
    ...params.transcript.map(
      (m) => `${m.role === 'customer' ? 'Customer' : 'Worker'}: ${m.text}`
    ),
    `Worker just said: ${lastWorkerMsg}`,
    `Respond as Customer:`,
  ].join('\n');

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });
    return (res.text ?? '').trim() || 'Thank you, what should I do next?';
  } catch {
    const fallback = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
    });
    return (fallback.text ?? '').trim() || 'Thank you, what should I do next?';
  }
}

export async function evaluatePracticeSession(params: {
  scenario: PracticeScenario;
  transcript: Array<{ role: 'customer' | 'worker'; text: string }>;
}): Promise<PracticeEvaluationResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is required for practice evaluation.');
  }

  const workerTurns = params.transcript.filter((t) => t.role === 'worker');
  if (workerTurns.length === 0) {
    return {
      overallScore: 0,
      accuracyScore: 0,
      procedureScore: 0,
      communicationScore: 0,
      privacyScore: 0,
      feedback: 'No worker responses were recorded in this practice session.',
      recommendations: [
        'Respond to the virtual customer’s request step by step before submitting for evaluation.',
      ],
    };
  }

  const evalPrompt = [
    `You are a strict Rwandan Cyber Café Training Assessor.`,
    `Evaluate the Cyber Café Worker's performance in this practice scenario:`,
    `Scenario: ${params.scenario.title}`,
    `Expected checklist:\n- ${params.scenario.goalChecklist.join('\n- ')}`,
    `Transcript:\n${params.transcript
      .map((m) => `${m.role === 'customer' ? 'Customer' : 'Worker'}: ${m.text}`)
      .join('\n')}`,
    `Score each criterion from 0 to 100 honestly based only on what the Worker actually wrote: accuracyScore, procedureScore, communicationScore, privacyScore (did they avoid asking for PINs/passwords and protect customer files?), overallScore, feedback (2-3 constructive sentences), and 2-3 specific recommendations.`,
  ].join('\n\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      overallScore: { type: Type.INTEGER },
      accuracyScore: { type: Type.INTEGER },
      procedureScore: { type: Type.INTEGER },
      communicationScore: { type: Type.INTEGER },
      privacyScore: { type: Type.INTEGER },
      feedback: { type: Type.STRING },
      recommendations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: [
      'overallScore',
      'accuracyScore',
      'procedureScore',
      'communicationScore',
      'privacyScore',
      'feedback',
      'recommendations',
    ],
  };

  let rawText = '{}';
  try {
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: evalPrompt,
      config: { responseMimeType: 'application/json', responseSchema },
    });
    rawText = res.text ?? '{}';
  } catch {
    const res = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: evalPrompt,
      config: { responseMimeType: 'application/json', responseSchema },
    });
    rawText = res.text ?? '{}';
  }

  let parsed: Partial<PracticeEvaluationResult> = {};
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned || '{}') as Partial<PracticeEvaluationResult>;
  } catch {
    const match = rawText.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]) as Partial<PracticeEvaluationResult>;
      } catch {
        parsed = {};
      }
    }
  }
  const clamp = (n: unknown) =>
    typeof n === 'number' && Number.isFinite(n)
      ? Math.max(0, Math.min(100, Math.round(n)))
      : 70;

  return {
    overallScore: clamp(parsed.overallScore),
    accuracyScore: clamp(parsed.accuracyScore),
    procedureScore: clamp(parsed.procedureScore),
    communicationScore: clamp(parsed.communicationScore),
    privacyScore: clamp(parsed.privacyScore),
    feedback:
      typeof parsed.feedback === 'string' && parsed.feedback.trim()
        ? parsed.feedback.trim()
        : 'Completed the customer interaction.',
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations.slice(0, 4).map(String)
      : ['Verify official steps and remind customers to protect personal credentials.'],
  };
}
