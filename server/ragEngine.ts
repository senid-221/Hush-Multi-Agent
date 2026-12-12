import { generateEmbeddingVector } from './aiProvider.ts';
import { recordAudit } from './monitoring.ts';

export type FreshnessStatus = 'verified' | 'needs_review' | 'outdated';

export interface KnowledgeSourceRecord {
  id: string;
  title: string;
  agency: string;
  sourceUrl: string;
  verified: boolean;
  freshnessStatus: FreshnessStatus;
  version: string;
  updatedAt: string;
  createdBy: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  docId: string;
  sourceId: string;
  title: string;
  agency: string;
  sourceUrl: string;
  verified: boolean;
  freshnessStatus: FreshnessStatus;
  chunkIndex: number;
  content: string;
  embedding: number[] | null;
  createdAt: string;
}

export interface RetrievedKnowledgeHit {
  chunkId: string;
  title: string;
  agency: string;
  sourceUrl: string;
  verified: boolean;
  freshnessStatus: FreshnessStatus;
  score: number;
  snippet: string;
}

const sourcesStore: KnowledgeSourceRecord[] = [
  {
    id: 'irembo-official-portal',
    title: 'IremboGov Citizen Services Official Documentation',
    agency: 'Irembo',
    sourceUrl: 'https://irembo.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'mifotra-recruitment-official',
    title: 'MIFOTRA Public Recruitment & Employment Guide',
    agency: 'MIFOTRA',
    sourceUrl: 'https://recruitment.mifotra.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'rra-official-tax-guide',
    title: 'Rwanda Revenue Authority (RRA) TIN, E-Tax & EBM Guide',
    agency: 'RRA',
    sourceUrl: 'https://www.rra.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'judiciary-iecms-official',
    title: 'Rwanda Judiciary IECMS Digital Case Filing Guide',
    agency: 'Judiciary / MINIJUST',
    sourceUrl: 'https://www.judiciary.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'kashempuruza-verification-policy',
    title: 'Kashempuruza Official Verification & Scope Record',
    agency: 'Kashempuruza',
    sourceUrl: '',
    verified: false,
    freshnessStatus: 'needs_review',
    version: '1.0',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'ejoheza-rssb-rab-minagri',
    title: 'EjoHeza, RSSB, RAB Smart Nkunganire & MINAGRI Reference',
    agency: 'EjoHeza / RSSB / RAB / MINAGRI',
    sourceUrl: 'https://www.rssb.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'microsoft-docs-ict',
    title: 'Windows OS, Word, Excel & Troubleshooting Reference',
    agency: 'Microsoft Docs',
    sourceUrl: 'https://learn.microsoft.com',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'google-gmail-security-docs',
    title: 'Gmail, Google Account Recovery & Drive Security Guide',
    agency: 'Google Support',
    sourceUrl: 'https://support.google.com/mail',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'rwanda-data-protection-basics',
    title: 'Cyber Café Privacy & Customer Document Handling SOP',
    agency: 'HUSH Training Standards',
    sourceUrl: 'https://www.dpo.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-01T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'coding-agent-crocbot-skill',
    title: 'Coding Agent Skill (crocbot) & Workdir Orchestration Guide',
    agency: 'HUSH Coding Agent',
    sourceUrl: 'https://github.com/moshehbenavraham/crocbot/tree/main/skills/coding-agent',
    verified: true,
    freshnessStatus: 'verified',
    version: '1.0.0',
    updatedAt: '2026-12-12T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'modern-web-systems-reference',
    title: 'Full-Stack Engineering: HTML5, JS/TS, Angular, Node.js, Python & C++',
    agency: 'HUSH Engineering',
    sourceUrl: 'https://angular.dev',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-12T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'erm-hospital-system-architecture',
    title: 'Hospital Management System (HMS) & Enterprise ERM Architecture Standard',
    agency: 'HUSH ERM Architect',
    sourceUrl: 'https://www.hl7.org/fhir/',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.1',
    updatedAt: '2026-12-12T08:00:00Z',
    createdBy: 'system',
  },
  {
    id: 'lc-os-project-framework',
    title: 'LC-OS-Project: Adoption Levels (0–4), Running Doc & Canonical Numbers',
    agency: 'LivingFramework LC-OS',
    sourceUrl: 'https://github.com/LivingFramework/LC-OS-Project',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.07',
    updatedAt: '2026-12-12T11:30:00Z',
    createdBy: 'system',
  },
  {
    id: 'lc-os-failure-taxonomy',
    title: 'LC-OS Failure Taxonomy & Repair Protocol (Stop -> Diagnose -> Rollback -> Note)',
    agency: 'LivingFramework LC-OS',
    sourceUrl: 'https://github.com/LivingFramework/LC-OS-Project/blob/main/references/failure-taxonomy.md',
    verified: true,
    freshnessStatus: 'verified',
    version: '2026.07',
    updatedAt: '2026-12-12T11:30:00Z',
    createdBy: 'system',
  },
];

const chunksStore: KnowledgeChunkRecord[] = [
  {
    id: 'chk-irembo-1',
    docId: 'doc-irembo-core',
    sourceId: 'irembo-official-portal',
    title: 'IremboGov Account, Services & Mobile Money Payment',
    agency: 'Irembo',
    sourceUrl: 'https://irembo.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'IremboGov (irembo.gov.rw) provides Rwandan citizen digital services including civil status certificates (birth, marriage, celibacy), criminal record clearance, National ID replacement, passport applications, provisional driving license exam registration, and land transfers. Applicants need their 16-digit National ID (or Passport), an active phone number or email, and pay via MTN MoMo (*182*8#), Airtel Money, or card using the generated billing code.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-mifotra-1',
    docId: 'doc-mifotra-core',
    sourceId: 'mifotra-recruitment-official',
    title: 'MIFOTRA E-Recruitment & Job Application Requirements',
    agency: 'MIFOTRA',
    sourceUrl: 'https://recruitment.mifotra.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'MIFOTRA manages public service recruitment through recruitment.mifotra.gov.rw (and e-recruitment portal). Applicants register using their National ID and valid email, complete profile education/experience fields, upload notified degree certificates and ID copy in PDF format, and submit before the published closing date. Cyber Café staff should check PDF size/legibility and never reuse another client account.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-rra-1',
    docId: 'doc-rra-core',
    sourceId: 'rra-official-tax-guide',
    title: 'RRA Taxpayer Registration, TIN, E-Tax & EBM Guidance',
    agency: 'RRA',
    sourceUrl: 'https://www.rra.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Rwanda Revenue Authority (rra.gov.rw) provides TIN registration (integrated with RDB business registration or individual TIN requests), E-Tax declarations (etax.rra.gov.rw), M-Declaration (*800#), and EBM v2 electronic billing invoicing. Cyber Café operators must guide taxpayers to verify official RRA declaration acknowledgement receipts and payment reference numbers without inventing tax rates or filing deadlines.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-imanza-1',
    docId: 'doc-imanza-core',
    sourceId: 'judiciary-iecms-official',
    title: 'Judiciary IECMS Portal & MAJ Legal Aid Guidance',
    agency: 'Judiciary / MINIJUST',
    sourceUrl: 'https://www.judiciary.gov.rw',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Rwanda digital judicial filings use IECMS (Integrated Electronic Case Management System via iecms.gov.rw) for submitting case files, tracking hearing dates, and downloading court judgments. Citizens seeking free legal orientation can visit District MAJ (Maison d’Accès à la Justice) offices or Abunzi mediation committees. General portal help is educational and does not constitute legal representation.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-kashempuruza-1',
    docId: 'doc-kashempuruza-policy',
    sourceId: 'kashempuruza-verification-policy',
    title: 'Kashempuruza Verification Policy',
    agency: 'Kashempuruza',
    sourceUrl: '',
    verified: false,
    freshnessStatus: 'needs_review',
    chunkIndex: 0,
    content:
      'No verified official Kashempuruza API endpoint or primary government portal record has been pre-ingested into the local HUSH repository yet. When a user asks about Kashempuruza procedures, HUSH must search real web grounding if available, cite only verified official portals found, and clearly disclose any step or portal that cannot be independently verified.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-ejoheza-rssb-1',
    docId: 'doc-ejoheza-rssb',
    sourceId: 'ejoheza-rssb-rab-minagri',
    title: 'EjoHeza (*506#), RSSB Imisanzu, Mutuelle (*909#) & RAB (*774#)',
    agency: 'EjoHeza / RSSB / RAB',
    sourceUrl: 'https://www.rssb.rw',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'EjoHeza Long-Term Savings uses *506# or ejoheza.gov.rw with a 16-digit National ID. RSSB Mutuelle de Santé payments use *909# or Irembo, and formal pension declarations use imisanzu.rssb.rw. RAB Smart Nkunganire agricultural input registration uses *774# with land UPI and farmer National ID.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-ict-1',
    docId: 'doc-ict-core',
    sourceId: 'microsoft-docs-ict',
    title: 'ICT Fundamentals, Windows Shortcuts & Printer Troubleshooting',
    agency: 'Microsoft Docs',
    sourceUrl: 'https://learn.microsoft.com',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Essential Windows Cyber Café workflows: Ctrl+C copy, Ctrl+V paste, Ctrl+P print, Ctrl+S save, Win+L lock screen, Ctrl+Shift+Esc Task Manager. When a printer shows Offline in Windows 11, check USB/Wi-Fi connection, open Printers & Scanners, clear stuck print spooler queue (services.msc -> Print Spooler -> Restart), and ensure "Use Printer Offline" is unchecked.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-email-privacy-1',
    docId: 'doc-email-privacy',
    sourceId: 'google-gmail-security-docs',
    title: 'Gmail Account Creation, Recovery & Cyber Café Privacy',
    agency: 'Google Support / DPO Rwanda',
    sourceUrl: 'https://support.google.com/mail',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'When helping a Cyber Café customer create a Gmail account, always use the customer’s own phone number for 2-Step Verification and recovery—never bind the Cyber Café’s phone or store the customer’s password. Always use an Incognito/Private browser window or sign out completely and clear saved form data after the customer finishes.',
    embedding: null,
    createdAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'chk-coding-agent-1',
    docId: 'doc-coding-agent-crocbot',
    sourceId: 'coding-agent-crocbot-skill',
    title: 'Coding Agent (crocbot coding_agent) & Multi-Language Engineering',
    agency: 'HUSH Coding Agent',
    sourceUrl: 'https://github.com/moshehbenavraham/crocbot/tree/main/skills/coding-agent',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Installed coding_agent skill (moshehbenavraham/crocbot): isolate tasks inside a scoped project workdir, keep long-running builds monitored with clear progress milestones, verify changes with automated tests before completion, and never run destructive git operations on live production workspaces. Supports HTML5/CSS3 responsive websites, Angular standalone components, Node.js/Express TypeScript APIs, Python FastAPI/Django services, and C++17/20 CMake modules.',
    embedding: null,
    createdAt: '2026-12-12T08:00:00Z',
  },
  {
    id: 'chk-modern-web-1',
    docId: 'doc-modern-web-systems',
    sourceId: 'modern-web-systems-reference',
    title: 'HTML, JavaScript, Angular, Node.js, Python & C++ Best Practices',
    agency: 'HUSH Engineering',
    sourceUrl: 'https://angular.dev',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Modern Web & Systems Standards: use semantic HTML5 landmarks and responsive CSS grid/flexbox; Angular standalone components with signals and typed HttpClient; Node.js Express with Zod schema validation and parameterized SQL; Python FastAPI with Pydantic models and pytest; modern C++17/20 using RAII, std::unique_ptr, std::vector, const-correctness, and AddressSanitizer testing.',
    embedding: null,
    createdAt: '2026-12-12T08:00:00Z',
  },
  {
    id: 'chk-erm-hospital-1',
    docId: 'doc-erm-hospital-core',
    sourceId: 'erm-hospital-system-architecture',
    title: 'Hospital Management System (HMS) ERM Modules, Schema & RBAC',
    agency: 'HUSH ERM Architect',
    sourceUrl: 'https://www.hl7.org/fhir/',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'Hospital Management System (HMS ERM) core modules: (1) Patient Registration & Medical Record Number (MRN) with Rwanda National ID/insurance lookup; (2) OPD/IPD Clinical Encounters, Vitals & Triage Queue; (3) Pharmacy Inventory with FEFO batch & expiry tracking; (4) Lab & Diagnostic Order/Result workflow; (5) Billing & Mutuelle de Santé / RSSB RAMA co-pay invoicing; (6) Strict Role-Based Access Control (Doctor, Nurse, Pharmacist, Lab Tech, Cashier, Admin) and append-only audit logs.',
    embedding: null,
    createdAt: '2026-12-12T08:00:00Z',
  },
  {
    id: 'chk-lc-os-1',
    docId: 'doc-lc-os-framework',
    sourceId: 'lc-os-project-framework',
    title: 'LC-OS Adoption Levels 0–4, Running Document & Canonical Numbers',
    agency: 'LivingFramework LC-OS',
    sourceUrl: 'https://github.com/LivingFramework/LC-OS-Project',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'LC-OS-Project (Living Context Operating System) prevents context and numeric drift across multi-session AI work. Choose the lightest fit: Level 0 (Native Workspace only), Level 1 (Light: Running Document + optional Canonical Numbers), Level 2 (Governed: Running Document, Canonical Numbers, Failure Log, Repair Protocol, Stability Ping), Level 3 (Full: Strategy Master, Challenge Protocol, Affective Governance), Level 4 (Research/Audit: TraceSpec + explicit version logs). Rule: add structure only when it protects the work more than it burdens the user.',
    embedding: null,
    createdAt: '2026-12-12T11:30:00Z',
  },
  {
    id: 'chk-lc-os-2',
    docId: 'doc-lc-os-taxonomy',
    sourceId: 'lc-os-failure-taxonomy',
    title: 'LC-OS Failure Taxonomy & Repair Protocol',
    agency: 'LivingFramework LC-OS',
    sourceUrl: 'https://github.com/LivingFramework/LC-OS-Project/blob/main/references/failure-taxonomy.md',
    verified: true,
    freshnessStatus: 'verified',
    chunkIndex: 0,
    content:
      'LC-OS Repair Protocol follows Stop -> Diagnose -> Rollback -> Note. The LC-OS Failure Taxonomy classifies human-AI collaboration failures into: Context and Memory Drift, File and Version Divergence, Numerical Reasoning Errors, Governance and Boundary Violations, Citation/Source Drift, and Execution/Tool Drift. Keep one canonical source for numbers and one authoritative Running Document per project.',
    embedding: null,
    createdAt: '2026-12-12T11:30:00Z',
  },
];

export function chunkText(
  text: string,
  maxChars = 900,
  overlap = 120
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length && chunks.length < 40) {
    let end = Math.min(normalized.length, start + maxChars);
    if (end < normalized.length) {
      const lastBreak = Math.max(
        normalized.lastIndexOf('\n', end),
        normalized.lastIndexOf('. ', end)
      );
      if (lastBreak > start + maxChars * 0.4) {
        end = lastBreak + 1;
      }
    }
    const piece = normalized.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function keywordScore(query: string, content: string): number {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  if (terms.length === 0) return 0;
  const hay = content.toLowerCase();
  let hits = 0;
  for (const t of terms) {
    if (hay.includes(t)) hits += 1;
  }
  return hits / terms.length;
}

export function listKnowledgeSources(): KnowledgeSourceRecord[] {
  return [...sourcesStore];
}

export function getKnowledgeStats() {
  return {
    sourceCount: sourcesStore.length,
    chunkCount: chunksStore.length,
    verifiedCount: sourcesStore.filter((s) => s.verified).length,
    needsReviewCount: sourcesStore.filter(
      (s) => s.freshnessStatus !== 'verified'
    ).length,
  };
}

export async function ingestKnowledgeDocument(params: {
  title: string;
  agency: string;
  sourceUrl?: string;
  content: string;
  verified?: boolean;
  actorUid: string;
}): Promise<{
  source: KnowledgeSourceRecord;
  chunksCreated: number;
  chunks: KnowledgeChunkRecord[];
}> {
  const now = new Date().toISOString();
  const sourceId = `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const source: KnowledgeSourceRecord = {
    id: sourceId,
    title: params.title.slice(0, 160),
    agency: params.agency.slice(0, 80),
    sourceUrl: (params.sourceUrl ?? '').slice(0, 512),
    verified: Boolean(params.verified),
    freshnessStatus: params.verified ? 'verified' : 'needs_review',
    version: '1.0',
    updatedAt: now,
    createdBy: params.actorUid,
  };
  sourcesStore.unshift(source);

  const pieces = chunkText(params.content, 900, 120);
  const createdChunks: KnowledgeChunkRecord[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    const embedding = await generateEmbeddingVector(piece);
    const chunk: KnowledgeChunkRecord = {
      id: `chk-${docId}-${i}`,
      docId,
      sourceId,
      title: source.title,
      agency: source.agency,
      sourceUrl: source.sourceUrl,
      verified: source.verified,
      freshnessStatus: source.freshnessStatus,
      chunkIndex: i,
      content: piece,
      embedding,
      createdAt: now,
    };
    chunksStore.unshift(chunk);
    createdChunks.push(chunk);
  }

  recordAudit({
    actorUid: params.actorUid,
    action: 'ingest_knowledge_document',
    resourceType: 'knowledge_source',
    resourceId: sourceId,
    outcome: 'allowed',
    detail: `title=${source.title}, chunks=${createdChunks.length}`,
  });

  return {
    source,
    chunksCreated: createdChunks.length,
    chunks: createdChunks,
  };
}

export async function searchKnowledgeBase(
  query: string,
  topK = 4,
  agencyFilter?: string
): Promise<RetrievedKnowledgeHit[]> {
  const queryVec = await generateEmbeddingVector(query);
  const candidates = agencyFilter
    ? chunksStore.filter((c) =>
        c.agency.toLowerCase().includes(agencyFilter.toLowerCase())
      )
    : chunksStore;

  const scored = candidates.map((chunk) => {
    const kw = keywordScore(query, `${chunk.title} ${chunk.agency} ${chunk.content}`);
    const vec =
      queryVec && chunk.embedding
        ? Math.max(0, cosineSimilarity(queryVec, chunk.embedding))
        : 0;
    const score = queryVec && chunk.embedding ? vec * 0.65 + kw * 0.35 : kw;
    return {
      chunkId: chunk.id,
      title: chunk.title,
      agency: chunk.agency,
      sourceUrl: chunk.sourceUrl,
      verified: chunk.verified,
      freshnessStatus: chunk.freshnessStatus,
      score: Number(score.toFixed(3)),
      snippet: chunk.content,
    };
  });

  return scored
    .filter((s) => s.score > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
