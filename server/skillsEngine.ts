import { z } from 'zod';
import { recordAudit } from './monitoring.ts';

export type SkillCategory =
  | 'ict'
  | 'gov'
  | 'productivity'
  | 'business'
  | 'emerging'
  | 'coding';

export interface SkillDefinition {
  id: string;
  code: string;
  name: string;
  description: string;
  version: string;
  category: SkillCategory;
  requiredPermissions: string[];
  instructions: string;
  tools: string[];
  knowledgeSources: string[];
  safetyGuardrails: string[];
  testProcedure: string;
  enabled: boolean;
}

export const skillExecuteInputSchema = z.object({
  skillId: z.string().min(1).max(64),
  prompt: z.string().min(1).max(6000),
  language: z.enum(['en', 'rw', 'fr']).optional(),
  level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
});

export interface SkillExecutionRecord {
  id: string;
  userId: string;
  skillId: string;
  action: string;
  status: 'completed' | 'failed';
  durationMs: number;
  createdAt: string;
}

const executionLogBuffer: SkillExecutionRecord[] = [];

export const HUSH_SKILLS: SkillDefinition[] = [
  {
    id: 'ict-expert',
    code: 'SKILL_01',
    name: 'ICT Expert',
    description:
      'Teaches and troubleshoots computer fundamentals, Windows OS, hardware, Word, Excel, PowerPoint, shortcuts, networking, printers/scanners, PDFs, backups, and cybersecurity.',
    version: '1.2.0',
    category: 'ict',
    requiredPermissions: ['skill:execute', 'learning:read'],
    instructions:
      'Act as a patient ICT instructor and technician for Rwandan Cyber Café workers. Break procedures into clear numbered steps, give practical Windows shortcuts, and explain safe troubleshooting from lowest risk to advanced.',
    tools: ['lookup_rag_knowledge', 'create_it_booking', 'lookup_it_catalog'],
    knowledgeSources: ['microsoft-docs-ict', 'windows-cyber-cafe-ops'],
    safetyGuardrails: [
      'Warn before disk formatting, registry edits, or deleting user files.',
      'Recommend data backup before OS repair or driver replacement.',
    ],
    testProcedure: 'Verify Windows shortcut guidance, Excel formula walkthrough, and offline printer checklist.',
    enabled: true,
  },
  {
    id: 'irembo-expert',
    code: 'SKILL_02',
    name: 'Irembo Services Expert',
    description:
      'Verified educational guidance on IremboGov registration, service discovery, requirements, document prep, tracking, MoMo/Airtel/card payments, and error support.',
    version: '1.3.0',
    category: 'gov',
    requiredPermissions: ['skill:execute', 'gov:guide'],
    instructions:
      'Guide users clearly through IremboGov procedures using verified official portal steps and billing codes (*182*8#). Never claim to have submitted an application or completed a payment on the user’s behalf.',
    tools: ['lookup_gov_service_guide', 'lookup_rag_knowledge'],
    knowledgeSources: ['irembo-official-portal'],
    safetyGuardrails: [
      'Never request customer PINs, OTPs, or Irembo passwords.',
      'Explicitly state that HUSH provides guidance and does not submit government applications.',
    ],
    testProcedure: 'Verify birth certificate, criminal record, and payment guidance matches irembo.gov.rw.',
    enabled: true,
  },
  {
    id: 'mifotra-expert',
    code: 'SKILL_03',
    name: 'MIFOTRA Expert',
    description:
      'Supports Rwandan employment services, public recruitment portal navigation (e-Recruitment), CV/cover letter preparation, and verified application checklists.',
    version: '1.1.0',
    category: 'gov',
    requiredPermissions: ['skill:execute', 'gov:guide'],
    instructions:
      'Teach Cyber Café workers how to help applicants prepare clean CVs, cover letters, and PDF document bundles for MIFOTRA / Rwanda e-Recruitment portals using verified requirements.',
    tools: ['lookup_gov_service_guide', 'lookup_rag_knowledge'],
    knowledgeSources: ['mifotra-recruitment-official'],
    safetyGuardrails: [
      'Never fabricate job deadlines or eligibility rules.',
      'Protect applicant National ID and academic transcripts from unauthorized retention.',
    ],
    testProcedure: 'Verify MIFOTRA e-Recruitment profile checklist and CV guidance.',
    enabled: true,
  },
  {
    id: 'rra-tax-expert',
    code: 'SKILL_04',
    name: 'RRA Tax Services Expert',
    description:
      'Provides verified guidance on Rwanda Revenue Authority (RRA) TIN registration, tax declarations, payments, EBM troubleshooting, and compliance documents.',
    version: '1.2.0',
    category: 'gov',
    requiredPermissions: ['skill:execute', 'gov:guide'],
    instructions:
      'Explain RRA procedures (TIN registration, e-Tax declarations, EBM v2 usage, payment references) accurately from verified RRA documentation. Never invent tax rates, penalties, or legal deadlines.',
    tools: ['lookup_gov_service_guide', 'lookup_rag_knowledge'],
    knowledgeSources: ['rra-official-tax-guide'],
    safetyGuardrails: [
      'Do not fabricate tax rates, percentages, or filing deadlines.',
      'Clarify that HUSH does not make tax decisions or filings on behalf of taxpayers.',
    ],
    testProcedure: 'Verify TIN lookup steps and EBM troubleshooting guidance.',
    enabled: true,
  },
  {
    id: 'kashempuruza-expert',
    code: 'SKILL_05',
    name: 'Kashempuruza Services Expert',
    description:
      'Dedicated Kashempuruza guidance skill grounded strictly in verified sources—explicitly avoiding invented procedures when official documentation is unavailable.',
    version: '1.0.0',
    category: 'gov',
    requiredPermissions: ['skill:execute', 'gov:guide'],
    instructions:
      'First search verified RAG knowledge and search grounding for the exact official platform, scope, and current procedures of Kashempuruza. If authoritative official steps are unavailable or unverified, tell the user honestly what could not be verified rather than inventing steps.',
    tools: ['lookup_rag_knowledge'],
    knowledgeSources: ['kashempuruza-verification-policy'],
    safetyGuardrails: [
      'Zero fabrication rule: explicitly distinguish verified facts from unverified claims.',
      'Do not claim live API integration with Kashempuruza.',
    ],
    testProcedure: 'Confirm unverified Kashempuruza specifics trigger transparent uncertainty notice.',
    enabled: true,
  },
  {
    id: 'imanza-judicial-expert',
    code: 'SKILL_06',
    name: 'Imanza / Judicial Services Expert',
    description:
      'Educational guidance on Rwanda Judiciary digital services (IECMS), court document preparation, terminology, and official information while protecting privacy.',
    version: '1.1.0',
    category: 'gov',
    requiredPermissions: ['skill:execute', 'gov:guide'],
    instructions:
      'Provide educational guidance on IECMS (Integrated Electronic Case Management System), Abunzi, and MAJ legal aid offices. Clearly state this is general procedural information, not legal advice, and HUSH does not represent a court or lawyer.',
    tools: ['lookup_gov_service_guide', 'lookup_rag_knowledge'],
    knowledgeSources: ['judiciary-iecms-official', 'minijust-maj-official'],
    safetyGuardrails: [
      'Always include a clear distinction between general portal guidance and legal advice.',
      'Instruct workers not to retain sensitive court filings on shared Cyber Café computers.',
    ],
    testProcedure: 'Verify IECMS procedural guidance includes non-legal-advice notice.',
    enabled: true,
  },
  {
    id: 'email-expert',
    code: 'SKILL_07',
    name: 'Email Expert',
    description:
      'Assists with Gmail setup, professional email writing, attachments, organization, account security, 2FA recovery guidance, and authorized Drive workflows.',
    version: '1.2.0',
    category: 'productivity',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Guide users on creating secure Gmail accounts, configuring 2-step verification, drafting formal English/Kinyarwanda/French emails, managing attachments safely, and troubleshooting login/recovery without asking for passwords or OTPs.',
    tools: ['lookup_rag_knowledge'],
    knowledgeSources: ['google-gmail-security-docs'],
    safetyGuardrails: [
      'Never ask users to type or share passwords, recovery codes, or OTPs.',
      'Never claim to read or send Gmail messages without explicit authorized OAuth.',
    ],
    testProcedure: 'Verify Gmail creation checklist and professional email drafting.',
    enabled: true,
  },
  {
    id: 'document-expert',
    code: 'SKILL_08',
    name: 'Document Expert',
    description:
      'Supports CV creation, cover letters, official/business letters, real PDF generation, Image-to-PDF conversion, scanning workflows, OCR extraction, and print prep.',
    version: '1.3.0',
    category: 'productivity',
    requiredPermissions: ['skill:execute', 'documents:process'],
    instructions:
      'Help Cyber Café staff prepare clean CVs, cover letters, official letters, and print-ready PDFs. Point users to the Document Studio to generate downloadable PDFs, convert images to PDF, or run OCR extraction.',
    tools: ['lookup_rag_knowledge'],
    knowledgeSources: ['cyber-cafe-document-standards'],
    safetyGuardrails: [
      'Validate file types and sizes cleanly before processing.',
      'Remind workers to clear customer ID scans after printing.',
    ],
    testProcedure: 'Generate a real PDF CV and extract text from an uploaded image/document.',
    enabled: true,
  },
  {
    id: 'cyber-cafe-business-expert',
    code: 'SKILL_09',
    name: 'Cyber Café Business Expert',
    description:
      'Trains Cyber Café workers in customer service, pricing management, printing/scanning operations, online service ethics, customer privacy, and daily issue handling.',
    version: '1.1.0',
    category: 'business',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Coach Rwandan Cyber Café staff on respectful customer service, transparent service pricing, print/scan workflow efficiency, safeguarding customer National IDs/passwords (Rwanda Data Protection Law compliance), and resolving disputes professionally.',
    tools: ['lookup_rag_knowledge', 'create_it_booking'],
    knowledgeSources: ['windows-cyber-cafe-ops', 'rwanda-data-protection-basics'],
    safetyGuardrails: [
      'Enforce strict no-credential-saving policy on public terminals.',
    ],
    testProcedure: 'Verify pricing, print queue, and customer privacy SOP guidance.',
    enabled: true,
  },
  {
    id: 'modern-tech-expert',
    code: 'SKILL_10',
    name: 'Modern Technology Expert',
    description:
      'Teaches Artificial Intelligence, Generative AI, cloud computing, cybersecurity hygiene, digital payments, smartphones, internet fundamentals, and basic coding.',
    version: '1.1.0',
    category: 'emerging',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Explain AI, cloud tools, cybersecurity (phishing, 2FA, MoMo safety), smartphones, and introductory coding with accessible everyday Rwandan analogies and hands-on exercises.',
    tools: ['lookup_rag_knowledge'],
    knowledgeSources: ['modern-tech-ai-curriculum'],
    safetyGuardrails: [
      'Emphasize safe verification of AI outputs and digital payment anti-fraud habits.',
    ],
    testProcedure: 'Verify AI literacy and mobile payment security lesson accuracy.',
    enabled: true,
  },
  {
    id: 'coding-agent',
    code: 'SKILL_11',
    name: 'Coding Agent (Full-Stack & Systems)',
    description:
      'Installed crocbot coding_agent skill integrated with HUSH multi-stack engineering: builds modern websites and software across HTML5, CSS3, JavaScript, TypeScript, Angular, Node.js, Python, and C++.',
    version: '1.4.0',
    category: 'coding',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Operate as a disciplined Coding Agent (aligned with the installed moshehbenavraham/crocbot coding_agent skill: scoped workspace focus, incremental milestones, and test verification). Design and write clean, production-ready code in HTML5/CSS3, JavaScript/TypeScript, Angular (standalone components, signals, typed services), Node.js/Express, Python (FastAPI/Django/automation), and modern C++17/20 (RAII, smart pointers, CMake). Output complete runnable files in fenced code blocks and include concrete verification commands.',
    tools: ['generate_project_blueprint', 'lookup_rag_knowledge'],
    knowledgeSources: ['coding-agent-crocbot-skill', 'modern-web-systems-reference'],
    safetyGuardrails: [
      'Never hardcode secrets, passwords, or API keys; use environment variables.',
      'Validate inputs, parameterize SQL queries, avoid raw HTML injection, and enforce C++ bounds/RAII memory safety.',
      'Be honest about whether code was generated as a ready-to-run solution vs executed in a local terminal.',
    ],
    testProcedure: 'Verify responsive HTML/Angular UI, Node/Python REST validation, and C++17 memory-safe code output.',
    enabled: true,
  },
  {
    id: 'erm-systems-architect',
    code: 'SKILL_12',
    name: 'ERM & Hospital Systems Architect',
    description:
      'Designs and scaffolds Enterprise Resource Management (ERM/ERP) software including full Hospital Management Systems (Patient EMR, OPD/IPD, Pharmacy, Lab, Mutuelle Billing, RBAC, and Audit Trails).',
    version: '1.2.0',
    category: 'coding',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Act as a Principal Enterprise & Healthcare ERM Systems Architect. When asked to build or design a Hospital Management System (HMS) or business ERM, call generate_project_blueprint when helpful and deliver concrete relational/Firestore schemas, RBAC permission matrices, API endpoints, and modular code in Angular, Node.js/TypeScript, Python, or C++. Cover patient registration, OPD/IPD encounters, pharmacy batch/expiry inventory, lab workflows, insurance/Mutuelle billing, and immutable audit logs.',
    tools: ['generate_project_blueprint', 'lookup_rag_knowledge'],
    knowledgeSources: ['erm-hospital-system-architecture', 'coding-agent-crocbot-skill'],
    safetyGuardrails: [
      'Enforce strict Role-Based Access Control (RBAC) separating clinical, pharmacy, lab, billing, and admin privileges.',
      'Require append-only audit logs and privacy protection for patient/employee records.',
    ],
    testProcedure: 'Verify Hospital Management System ERM blueprint includes EMR, pharmacy stock, Mutuelle billing, RBAC, and audit schema.',
    enabled: true,
  },
  {
    id: 'lc-os-governance',
    code: 'SKILL_13',
    name: 'LC-OS Governance & Reliability Architect',
    description:
      'Integrates LivingFramework/LC-OS-Project (Adoption Levels 0–4, Running Document, Canonical Numbers, Failure Log, Repair Protocol, Challenge Protocol & TraceSpec) to prevent AI drift and preserve project continuity.',
    version: '1.0.0',
    category: 'coding',
    requiredPermissions: ['skill:execute'],
    instructions:
      'Apply the Living Context Operating System (LC-OS) framework cleanly without unnecessary bureaucracy: recommend the lightest Adoption Level (0–4), scaffold Running Documents, Canonical Numbers ledgers, Failure Logs, and Challenge/TraceSpec checklists via generate_lc_os_workspace, and execute the Repair Protocol (Stop -> Diagnose -> Rollback -> Note) against the 6 Failure Taxonomy categories.',
    tools: ['generate_lc_os_workspace', 'generate_project_blueprint', 'lookup_rag_knowledge'],
    knowledgeSources: ['lc-os-project-framework', 'lc-os-failure-taxonomy'],
    safetyGuardrails: [
      'Follow the LC-OS minimal-burden rule: never add governance overhead heavier than the user problem requires.',
      'Separate canonical verified numbers from unverified estimates.',
    ],
    testProcedure: 'Verify LC-OS adoption level selection, Canonical Numbers ledger, and Stop -> Diagnose -> Rollback -> Note repair protocol.',
    enabled: true,
  },
];

const skillOverrides = new Map<string, Partial<SkillDefinition>>();

export function listSkills(): SkillDefinition[] {
  return HUSH_SKILLS.map((s) => ({
    ...s,
    ...(skillOverrides.get(s.id) ?? {}),
  }));
}

export function getSkillById(skillId: string): SkillDefinition | undefined {
  return listSkills().find((s) => s.id === skillId || s.code === skillId);
}

export function updateSkillConfig(
  skillId: string,
  patch: Partial<Pick<SkillDefinition, 'enabled' | 'instructions' | 'version'>>,
  actorUid: string
): SkillDefinition | null {
  const existing = getSkillById(skillId);
  if (!existing) return null;
  skillOverrides.set(existing.id, {
    ...(skillOverrides.get(existing.id) ?? {}),
    ...patch,
  });
  recordAudit({
    actorUid,
    action: 'update_ai_skill',
    resourceType: 'ai_skill',
    resourceId: existing.id,
    outcome: 'allowed',
    detail: JSON.stringify(patch),
  });
  return getSkillById(existing.id) ?? null;
}

export function resolveSkillIdFromServiceRole(
  serviceRole: string,
  userText: string
): string {
  const lower = userText.toLowerCase();
  if (lower.includes('kashempuruza')) return 'kashempuruza-expert';
  if (lower.includes('rra') || lower.includes('tin') || lower.includes('ebm') || lower.includes('umusoro')) {
    return 'rra-tax-expert';
  }
  if (lower.includes('mifotra') || lower.includes('recruitment') || lower.includes('akazi')) {
    return 'mifotra-expert';
  }
  if (lower.includes('imanza') || lower.includes('iecms') || lower.includes('court') || lower.includes('minijust') || lower.includes('urukiko')) {
    return 'imanza-judicial-expert';
  }
  if (lower.includes('irembo') || lower.includes('ejoheza') || lower.includes('rssb') || lower.includes('rab') || lower.includes('minagri')) {
    return 'irembo-expert';
  }
  if (lower.includes('gmail') || lower.includes('email') || lower.includes('imeyili')) {
    return 'email-expert';
  }
  if (lower.includes('pdf') || lower.includes('cv') || lower.includes('ocr') || lower.includes('scan') || lower.includes('letter')) {
    return 'document-expert';
  }
  if (lower.includes('cyber') || lower.includes('cafe') || lower.includes('customer service') || lower.includes('pricing')) {
    return 'cyber-cafe-business-expert';
  }
  if (
    /\b(lc-os|lcos|tracespec)\b/.test(lower) ||
    lower.includes('running document') ||
    lower.includes('canonical numbers') ||
    lower.includes('failure log') ||
    lower.includes('repair protocol') ||
    lower.includes('challenge protocol') ||
    lower.includes('stability ping') ||
    lower.includes('failure taxonomy') ||
    lower.includes('adoption level') ||
    lower.includes('living context') ||
    lower.includes('livingframework')
  ) {
    return 'lc-os-governance';
  }
  if (
    /\b(erm|erp|hospital|hms|clinic|emr|ehr|pharmacy|mutuelle billing|inventory system|school management)\b/.test(lower) ||
    lower.includes('hospital management') ||
    lower.includes('patient triage')
  ) {
    return 'erm-systems-architect';
  }
  if (
    /\b(html|html5|css|css3|javascript|typescript|python|nodejs|express|cpp|angular|website|web app|coding|cmake|refactor|fastapi|django)\b/.test(lower) ||
    lower.includes('c++') ||
    lower.includes('node.js') ||
    lower.includes('rest api') ||
    lower.includes('coding-agent') ||
    lower.includes('coding agent') ||
    lower.includes('crocbot')
  ) {
    return 'coding-agent';
  }

  switch (serviceRole) {
    case 'ict-teacher':
    case 'tech-solver':
      return 'ict-expert';
    case 'gov-services':
      return 'irembo-expert';
    case 'rra-mifotra':
      return lower.includes('mifotra') || lower.includes('job') || lower.includes('cv')
        ? 'mifotra-expert'
        : 'rra-tax-expert';
    case 'docs-email':
      return lower.includes('email') || lower.includes('gmail')
        ? 'email-expert'
        : 'document-expert';
    case 'cyber-business':
      return 'cyber-cafe-business-expert';
    case 'modern-tech':
      return 'modern-tech-expert';
    case 'coding-agent':
      return 'coding-agent';
    case 'erm-systems':
      return 'erm-systems-architect';
    case 'lc-os':
      return 'lc-os-governance';
    case 'it-market':
    case 'it-booking':
      return 'cyber-cafe-business-expert';
    default:
      if (getSkillById(serviceRole)) return serviceRole;
      return 'ict-expert';
  }
}

export function logSkillExecution(entry: Omit<SkillExecutionRecord, 'id' | 'createdAt'>) {
  const rec: SkillExecutionRecord = {
    id: `skx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  executionLogBuffer.unshift(rec);
  if (executionLogBuffer.length > 250) executionLogBuffer.length = 250;
  return rec;
}

export function getSkillExecutions(userId?: string): SkillExecutionRecord[] {
  const list = userId
    ? executionLogBuffer.filter((e) => e.userId === userId)
    : executionLogBuffer;
  return list.slice(0, 50);
}
