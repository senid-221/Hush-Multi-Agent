import 'dotenv/config';
import 'express-async-errors';
import express from 'express';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ThinkingLevel, Type, type FunctionDeclaration } from '@google/genai';
import { z } from 'zod';
import {
  GOV_SERVICES_DIRECTORY,
  IT_EQUIPMENT_CATALOG,
  buildRoleSystemContext,
  createBookingRecord,
  createMarketMatchRecord,
  generateLcOsGovernancePack,
  generateProjectBlueprint,
  inferActionLabelForTool,
  lookupGovService,
  lookupItCatalog,
  classifyPromptMode,
  type HushServiceRole,
  type PromptInteractionMode,
  type ResponseDeliveryMode,
  type TaskSummaryCard,
} from './src/utils/hushServices.ts';
import {
  authenticateOptional,
  createRateLimiter,
  requireAuth,
  requireRole,
  sanitizePlainText,
  securityHeadersMiddleware,
  type AuthenticatedRequest,
} from './server/authMiddleware.ts';
import {
  callOpenAIChatAdapter,
  getGeminiClient,
  getProviderStatus,
  isOpenAIConfigured,
  resolveModelName,
} from './server/aiProvider.ts';
import {
  detectTextLanguage,
  extractDocumentContent,
  generatePdfDocument,
} from './server/documentService.ts';
import {
  getCourseDetail,
  getQuizForClient,
  gradeQuizAttempt,
  listCourses,
} from './server/learningEngine.ts';
import {
  getMonitoringOverview,
  getSystemConfig,
  recordAudit,
  recordError,
  recordUsage,
  redactSensitiveText,
  updateSystemConfig,
} from './server/monitoring.ts';
import {
  evaluatePracticeSession,
  getPracticeScenario,
  listPracticeScenarios,
  simulateCustomerTurn,
} from './server/practiceEngine.ts';
import {
  getKnowledgeStats,
  ingestKnowledgeDocument,
  listKnowledgeSources,
  searchKnowledgeBase,
} from './server/ragEngine.ts';
import {
  getSkillById,
  getSkillExecutions,
  listSkills,
  logSkillExecution,
  resolveSkillIdFromServiceRole,
  skillExecuteInputSchema,
  updateSkillConfig,
} from './server/skillsEngine.ts';
import { resolveVoiceProfile, type MascotAgentState } from './server/voiceService.ts';
import { callProvider, callProviderWithFallback, getAvailableProviders, type ProviderId } from './server/providerGateway.ts';
import authRouter from './server/authRoutes.ts';
import { prisma } from './server/prisma.ts';
feat/codespace-isolated-runner
// Shared billing and token-reservation helpers used by API routes.
import {
  SUBSCRIPTION_PLANS,
  getBillingStatus,
  reserveTrialTokens,
  settleTokenReservation,
  releaseTokenReservation,
  estimateTokensFromText,
} from './server/billing.ts';
=======
 main

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const DEFAULT_APPEARANCE = {
  fontFamily: 'DM Sans',
  headingFontFamily: 'Outfit',
  baseFontSize: 15,
  headingScale: 1,
  accentColor: '#6d4aff',
  backgroundColor: '#050505',
  surfaceColor: '#1a1a1a',
  textColor: '#f4f4f5',
  mutedColor: '#8b8b92',
  borderColor: '#2c2c2e',
  borderRadius: 16,
};


interface IncomingAttachment {
  id: string;
  name: string;
  kind: 'image' | 'sketch' | 'text';
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  text: string;
  attachments?: IncomingAttachment[];
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  model?: string;
  provider?: ProviderId;
  serviceRole?: HushServiceRole;
  deliveryMode?: ResponseDeliveryMode;
  skillId?: string;
  tools?: {
    showReasoning?: boolean;
    clarifyQuestions?: boolean;
    responseStyle?: 'concise' | 'detailed';
  };
  isClarificationFollowup?: boolean;
}

const HUSH_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'lookup_rag_knowledge',
    description:
      'Search HUSH curated Rwandan digital service knowledge base (Irembo, MIFOTRA, RRA, Judiciary IECMS, Kashempuruza verification policy, EjoHeza, RSSB, RAB, ICT, Gmail & Cyber Café SOPs).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search query or topic keyword.',
        },
        agencyFilter: {
          type: Type.STRING,
          description: 'Optional agency filter such as Irembo, RRA, MIFOTRA, Judiciary.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'lookup_gov_service_guide',
    description:
      'Look up structured official Rwandan government digital service steps, portals, USSD codes, and requirements for Irembo, EjoHeza, RSSB, MINIJUST, RAB, or MINAGRI.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        agencyQuery: {
          type: Type.STRING,
          description:
            'Agency name or topic such as Irembo, EjoHeza, RSSB, MINIJUST, RAB, MINAGRI, birth certificate, pension, Mutuelle, or seeds.',
        },
      },
      required: ['agencyQuery'],
    },
  },
  {
    name: 'lookup_it_catalog',
    description:
      'Search Hush IT equipment catalog for laptops, routers, printers, or desktops with specs, RWF/USD pricing, and seller availability.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Equipment keyword like laptop, ThinkPad, router, printer, desktop, or all.',
        },
        maxBudgetRwf: {
          type: Type.NUMBER,
          description: 'Optional maximum budget in Rwandan Francs (RWF).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_it_booking',
    description:
      'Create an IT booking for hardware repair, Wi-Fi/network setup, ICT computer skills training, or assisted government digital service support.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        serviceType: {
          type: Type.STRING,
          description: 'Short name of the IT or training service to book.',
        },
        customerName: {
          type: Type.STRING,
          description: 'Customer or team name if provided.',
        },
        preferredDate: {
          type: Type.STRING,
          description: 'Requested date or timeframe if mentioned.',
        },
        location: {
          type: Type.STRING,
          description: 'City, district, or remote.',
        },
        notes: {
          type: Type.STRING,
          description: 'Additional technical notes or requirements.',
        },
      },
      required: ['serviceType'],
    },
  },
  {
    name: 'match_buyer_seller',
    description:
      'Create a seller-buyer match card for someone looking to buy or sell IT equipment.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        role: {
          type: Type.STRING,
          description: 'Either "buyer" or "seller".',
        },
        itemSummary: {
          type: Type.STRING,
          description: 'Equipment item and quantity requested or offered.',
        },
        budgetOrPrice: {
          type: Type.STRING,
          description: 'Target budget or asking price in RWF or USD.',
        },
        location: {
          type: Type.STRING,
          description: 'Location such as Kigali, Huye, Musanze, or Rubavu.',
        },
      },
      required: ['role', 'itemSummary'],
    },
  },
  {
    name: 'generate_project_blueprint',
    description:
      'Generate a structured software engineering or Enterprise/Hospital ERM architecture blueprint card covering tech stack, core modules, database entities, RBAC security gates, and test checklist.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        projectType: {
          type: Type.STRING,
          description:
            'One of: hospital_erm, enterprise_erm, modern_website, fullstack_app, systems_cpp_python.',
        },
        projectName: {
          type: Type.STRING,
          description: 'Human-readable project or system name.',
        },
        primaryStack: {
          type: Type.STRING,
          description: 'Requested languages/frameworks such as Angular + Node.js, HTML/CSS/JS, Python FastAPI, or C++17.',
        },
        targetModules: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Optional list of modules to highlight (e.g., Patient EMR, Pharmacy, Lab, Billing).',
        },
      },
      required: ['projectType'],
    },
  },
  {
    name: 'generate_lc_os_workspace',
    description:
      'Create an LC-OS (Living Context Operating System) governance pack recommending Adoption Level 0–4, Running Document, Canonical Numbers, Failure Log, and Repair Protocol.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        adoptionLevel: {
          type: Type.STRING,
          description: 'One of: level_0, level_1, level_2, level_3, level_4.',
        },
        projectName: {
          type: Type.STRING,
          description: 'Human-readable project name.',
        },
        focusDomain: {
          type: Type.STRING,
          description: 'Domain such as Software Engineering, Hospital ERM, Research, or Business Ops.',
        },
      },
      required: ['adoptionLevel'],
    },
  },
];

async function executeBackendTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ result: unknown; taskCard?: TaskSummaryCard }> {
  if (name === 'lookup_rag_knowledge') {
    const query = typeof args.query === 'string' ? args.query : '';
    const agencyFilter =
      typeof args.agencyFilter === 'string' ? args.agencyFilter : undefined;
    const hits = await searchKnowledgeBase(query, 4, agencyFilter);
    return { result: { hits } };
  }
  if (name === 'lookup_gov_service_guide') {
    const query = typeof args.agencyQuery === 'string' ? args.agencyQuery : '';
    const guides = lookupGovService(query);
    return { result: { guides } };
  }
  if (name === 'lookup_it_catalog') {
    const query = typeof args.query === 'string' ? args.query : 'all';
    const maxBudget =
      typeof args.maxBudgetRwf === 'number' ? args.maxBudgetRwf : undefined;
    const items = lookupItCatalog(query, maxBudget);
    return { result: { items } };
  }
  if (name === 'create_it_booking') {
    const card = createBookingRecord({
      serviceType:
        typeof args.serviceType === 'string'
          ? args.serviceType
          : 'IT Consultation',
      customerName:
        typeof args.customerName === 'string' ? args.customerName : undefined,
      preferredDate:
        typeof args.preferredDate === 'string' ? args.preferredDate : undefined,
      location: typeof args.location === 'string' ? args.location : undefined,
      notes: typeof args.notes === 'string' ? args.notes : undefined,
    });
    return { result: { booking: card }, taskCard: card };
  }
  if (name === 'match_buyer_seller') {
    const roleVal = args.role === 'seller' ? 'seller' : 'buyer';
    const card = createMarketMatchRecord({
      role: roleVal,
      itemSummary:
        typeof args.itemSummary === 'string' ? args.itemSummary : 'IT Equipment',
      budgetOrPrice:
        typeof args.budgetOrPrice === 'string' ? args.budgetOrPrice : undefined,
      location: typeof args.location === 'string' ? args.location : undefined,
    });
    return { result: { match: card }, taskCard: card };
  }
  if (name === 'generate_project_blueprint') {
    const rawType = typeof args.projectType === 'string' ? args.projectType : 'fullstack_app';
    const validTypes = new Set([
      'hospital_erm',
      'enterprise_erm',
      'modern_website',
      'fullstack_app',
      'systems_cpp_python',
    ]);
    const projectType = (validTypes.has(rawType) ? rawType : 'fullstack_app') as
      | 'hospital_erm'
      | 'enterprise_erm'
      | 'modern_website'
      | 'fullstack_app'
      | 'systems_cpp_python';
    const targetModules = Array.isArray(args.targetModules)
      ? args.targetModules.filter((m): m is string => typeof m === 'string')
      : undefined;
    const blueprint = generateProjectBlueprint({
      projectType,
      projectName: typeof args.projectName === 'string' ? args.projectName : undefined,
      primaryStack: typeof args.primaryStack === 'string' ? args.primaryStack : undefined,
      targetModules,
    });
    return { result: { architecture: blueprint.architecture }, taskCard: blueprint.taskCard };
  }
  if (name === 'generate_lc_os_workspace') {
    const rawLevel = typeof args.adoptionLevel === 'string' ? args.adoptionLevel : 'level_2';
    const validLevels = new Set(['level_0', 'level_1', 'level_2', 'level_3', 'level_4']);
    const adoptionLevel = (validLevels.has(rawLevel) ? rawLevel : 'level_2') as
      | 'level_0'
      | 'level_1'
      | 'level_2'
      | 'level_3'
      | 'level_4';
    const pack = generateLcOsGovernancePack({
      adoptionLevel,
      projectName: typeof args.projectName === 'string' ? args.projectName : undefined,
      focusDomain: typeof args.focusDomain === 'string' ? args.focusDomain : undefined,
    });
    return { result: { governance: pack.governance }, taskCard: pack.taskCard };
  }
  return { result: { status: 'unsupported_tool' } };
}

function buildSystemInstruction(params: {
  serviceRole: HushServiceRole;
  deliveryMode: ResponseDeliveryMode;
  responseStyle: 'concise' | 'detailed';
  skillId: string;
  ragContextText: string;
}): string {
  const roleContext = buildRoleSystemContext(
    params.serviceRole,
    params.deliveryMode
  );
  const skill = getSkillById(params.skillId);
  const skillSection = skill
    ? [
        `Active Skill (${skill.code} - ${skill.name}): ${skill.instructions}`,
        skill.safetyGuardrails.length > 0
          ? `Safety Guardrails: ${skill.safetyGuardrails.join(' ')}`
          : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  const lengthRule =
    params.responseStyle === 'detailed'
      ? 'Give a thorough, well-structured answer with practical examples and verification steps.'
      : 'Keep paragraphs short, scannable, and practical.';

  const isCodingSkill =
    skill?.category === 'coding' ||
    params.serviceRole === 'coding-agent' ||
    params.serviceRole === 'erm-systems' ||
    params.serviceRole === 'lc-os';
  const formattingRule = isCodingSkill
    ? 'Formatting rule: Keep prose explanations clean without **bold** asterisks or ### headings, and ALWAYS place source code, schemas, LC-OS markdown templates, HTML/CSS/JS, Angular, Node.js, Python, or C++ snippets inside properly labeled fenced code blocks (for example ```html, ```markdown, ```python, ```cpp, ```ts, ```sql). Whenever the user asks to build, design, or preview a website, landing page, web app, dashboard, or ERM/management system UI, ALWAYS output one complete, self-contained interactive ```html document (with embedded <style> and interactive vanilla <script>, zero external CDN script tags or external placeholder image URLs) so HUSH Live Preview renders the finished working website or system directly in the chat.'
    : 'Formatting rule: Do NOT output raw Markdown clutter like **bold** asterisks or ### headings. Write clean plain headings, short paragraphs, or numbered steps (1., 2., 3.). Use fenced code blocks (```lang) only if providing code; if building a website or interactive UI preview, place the complete self-contained HTML+CSS+JS inside a single ```html block so HUSH renders a live preview.';

  return [
    roleContext,
    skillSection,
    params.ragContextText
      ? `Verified HUSH Knowledge Base Context:\n${params.ragContextText}`
      : '',
    'Respond in the exact language the user writes in (for example Kinyarwanda, English, or French).',
    'Never ask for customer passwords, PINs, OTPs, or private MoMo codes. Never fabricate verified facts, tax rates, deadlines, or API outcomes.',
    'When the user asks about Irembo, MIFOTRA, RRA, Judiciary/MINIJUST, Kashempuruza, EjoHeza, RSSB, RAB, MINAGRI, IT equipment pricing, bookings, buyer/seller matching, LC-OS project governance, or building modern websites / Python / Node / C++ / Angular / Hospital ERM systems, use the available backend tools (such as generate_project_blueprint, generate_lc_os_workspace, or lookup_rag_knowledge) and web search when helpful to ground your answer in real details.',
    lengthRule,
    formattingRule,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function toGeminiContents(messages: IncomingMessage[]) {
  return messages.map((msg) => {
    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (msg.attachments && msg.attachments.length > 0) {
      for (const att of msg.attachments) {
        if ((att.kind === 'image' || att.kind === 'sketch') && att.dataUrl) {
          const commaIdx = att.dataUrl.indexOf(',');
          const base64Data =
            commaIdx >= 0 ? att.dataUrl.slice(commaIdx + 1) : att.dataUrl;
          if (base64Data) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType || 'image/png',
                data: base64Data,
              },
            });
          }
        } else if (att.kind === 'text' && att.textContent) {
          parts.push({
            text: `[Attached file: ${att.name}]\n${att.textContent.slice(0, 12000)}`,
          });
        }
      }
    }

    if (msg.text && msg.text.trim().length > 0) {
      parts.push({ text: msg.text });
    } else if (parts.length === 0) {
      parts.push({ text: 'Please examine the attachment.' });
    }

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

function extractGroundingSources(
  response: unknown
): Array<{ title: string; uri: string }> {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const chunks = r?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: Array<{ title: string; uri: string }> = [];
  for (const c of chunks) {
    const uri = c?.web?.uri;
    const title = c?.web?.title || uri;
    if (uri && title && !seen.has(uri)) {
      seen.add(uri);
      out.push({ title, uri });
    }
  }
  return out.slice(0, 5);
}

function sendSseEvent(res: express.Response, payload: Record<string, unknown>) {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

function mapGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      code: 'rate_limited',
      message: 'Too many requests right now. Wait a moment and try again.',
    };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      code: 'auth_error',
      message:
        'The Gemini API key could not be verified. Check Settings > Secrets and try again.',
    };
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return {
      status: 503,
      code: 'service_unavailable',
      message: 'The AI model is temporarily busy. Please wait a moment and try again.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'model_not_found',
      message:
        'The selected model is currently unavailable. Try switching models and retrying.',
    };
  }
  return {
    status: 500,
    code: 'upstream_error',
    message:
      'Something went wrong while getting a reply. Try sending your message again.',
  };
}

function shouldFallbackToBackup(err: unknown): boolean {
  const raw = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (
    raw.includes('api_key_invalid') ||
    raw.includes('permission_denied') ||
    raw.includes('403') ||
    raw.includes('401')
  ) {
    return false;
  }
  return (
    raw.includes('429') ||
    raw.includes('resource_exhausted') ||
    raw.includes('quota') ||
    raw.includes('rate limit') ||
    raw.includes('rate_limit') ||
    raw.includes('503') ||
    raw.includes('500') ||
    raw.includes('502') ||
    raw.includes('504') ||
    raw.includes('unavailable') ||
    raw.includes('high demand') ||
    raw.includes('overloaded') ||
    raw.includes('invalid_argument') ||
    raw.includes('400') ||
    raw.includes('404') ||
    raw.includes('not_found')
  );
}

const knowledgeIngestSchema = z.object({
  title: z.string().min(2).max(160),
  agency: z.string().min(2).max(80),
  sourceUrl: z.string().max(512).optional(),
  content: z.string().min(20).max(40000),
  verified: z.boolean().optional(),
});

const assessmentSubmitSchema = z.object({
  quizId: z.string().min(1).max(64),
  answers: z.array(z.number().int().min(-1).max(10)).min(1).max(40),
  recipientName: z.string().max(120).optional(),
});

const practiceTurnSchema = z.object({
  scenarioId: z.string().min(1).max(64),
  transcript: z
    .array(
      z.object({
        role: z.enum(['customer', 'worker']),
        text: z.string().min(1).max(4000),
      })
    )
    .min(1)
    .max(40),
});

const generatePdfSchema = z.object({
  kind: z.enum(['cv', 'cover_letter', 'official_letter', 'business_doc', 'image_to_pdf']),
  title: z.string().min(1).max(120),
  bodyText: z.string().max(25000).default(''),
  authorName: z.string().max(120).optional(),
  imageDataUrl: z.string().max(7_500_000).optional(),
});

const extractDocSchema = z.object({
  fileName: z.string().min(1).max(160),
  mimeType: z.string().min(1).max(120),
  dataUrl: z.string().max(8_000_000).optional(),
  textContent: z.string().max(50000).optional(),
});


const paymentMethodSchema = z.object({
  key: z.string().min(2).max(40).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(80),
  provider: z.string().min(2).max(80),
  enabled: z.boolean().default(true),
  currency: z.string().length(3).default('USD'),
  instructions: z.string().min(3).max(2000),
  accountName: z.string().max(120).optional().nullable(),
  accountRef: z.string().max(120).optional().nullable(),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});
const appearanceSchema = z.object({
  fontFamily: z.enum(['DM Sans', 'Inter', 'Roboto', 'Arial', 'system-ui']),
  headingFontFamily: z.enum(['Outfit', 'Inter', 'Roboto', 'Arial', 'system-ui']),
  baseFontSize: z.number().min(12).max(20),
  headingScale: z.number().min(0.8).max(1.5),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  surfaceColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  mutedColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  borderColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  borderRadius: z.number().min(4).max(28),
});

const adminConfigPatchSchema = z.object({
  activeProvider: z.enum(['gemini', 'openai']).optional(),
  defaultModel: z.enum(['hush-core', 'hush-mini']).optional(),
  rateLimitPerMinute: z.number().int().min(5).max(600).optional(),
  maintenanceMode: z.boolean().optional(),
});

const adminSkillPatchSchema = z.object({
  enabled: z.boolean().optional(),
  instructions: z.string().min(10).max(2000).optional(),
  version: z.string().min(1).max(24).optional(),
});

const sharedPreviews = new Map<string, { html: string; expiresAt: number }>();
const PREVIEW_TTL_MS = 60 * 60 * 1000;
const MAX_SHARED_PREVIEWS = 100;

export function createHushApiApp() {
  const app = express();
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '15mb' }));
  app.use(authenticateOptional);
  app.use('/api/auth', authRouter);

  // Short-lived, read-only public previews for scanning the Codespace QR on another device.
  app.post('/api/previews', (req, res) => {
    const parsed = z.object({ html: z.string().min(1).max(500_000) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ code: 'invalid_preview_payload' });
      return;
    }
    const now = Date.now();
    for (const [id, preview] of sharedPreviews) {
      if (preview.expiresAt <= now) sharedPreviews.delete(id);
    }
    if (sharedPreviews.size >= MAX_SHARED_PREVIEWS) {
      const oldest = sharedPreviews.keys().next().value;
      if (oldest) sharedPreviews.delete(oldest);
    }
    const id = randomUUID();
    sharedPreviews.set(id, { html: parsed.data.html, expiresAt: now + PREVIEW_TTL_MS });
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ id, expiresInSeconds: PREVIEW_TTL_MS / 1000 });
  });

  app.get('/preview/:id', (req, res) => {
    const preview = sharedPreviews.get(req.params.id);
    if (!preview || preview.expiresAt <= Date.now()) {
      sharedPreviews.delete(req.params.id);
      res.status(404).type('text').send('This shared preview has expired. Create a new QR code from HUSH Codespace.');
      return;
    }
    // Keep generated code in a sandboxed child frame, never in the HUSH origin.
    const safeHtml = JSON.stringify(preview.html).replace(/</g, '\\u003c');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HUSH Live Preview</title><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;background:#08090d}</style></head><body><iframe id="preview" title="Shared HUSH preview" sandbox="allow-scripts allow-forms"></iframe><script>document.getElementById('preview').srcdoc=${safeHtml};</script></body></html>`);
  });

  const aiRateLimiter = createRateLimiter(getSystemConfig().rateLimitPerMinute);

  app.get('/api/health', async (_req, res) => {
    let databaseConnected = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      databaseConnected = true;
    } catch (error) {
      console.error('HUSH health check: database connection failed:', error instanceof Error ? error.message : 'unknown error');
    }

    const providerStatus = getProviderStatus();
    const knowledge = getKnowledgeStats();
    const sysCfg = getSystemConfig();
    const ok = databaseConnected;
    res.status(ok ? 200 : 503).json({
      ok,
      service: 'hush-platform',
      databaseConfigured: Boolean(process.env.DATABASE_URL),
      databaseConnected,
      geminiConfigured: Boolean(getGeminiClient()),
      openaiConfigured: isOpenAIConfigured(),
      activeProvider: providerStatus.activeProvider,
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI),
      knowledgeSources: knowledge.sourceCount,
      knowledgeChunks: knowledge.chunkCount,
      skillsCount: listSkills().length,
      maintenanceMode: sysCfg.maintenanceMode,
    });
  });

  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    res.json({
      actor: req.actor ?? {
        uid: 'guest',
        email: null,
        emailVerified: false,
        displayName: 'Guest Workspace',
        role: 'cyber_cafe_worker',
        isGuest: true,
      },
    });
  });

  // --- Modular Skills Endpoints ---
  app.get('/api/ai/providers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ providers: getAvailableProviders() });
  });

  app.get('/api/billing/plans', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = await prisma.planConfiguration.findMany({ where: { enabled: true }, orderBy: { priceUsd: 'asc' } });
    const plans = configured.length
      ? [SUBSCRIPTION_PLANS[0], ...configured.map((p) => ({ id: p.planId, name: p.name, priceUsd: p.priceUsd, interval: p.interval, trialDays: 0, tokenLimit: p.monthlyTokenLimit }))]
      : SUBSCRIPTION_PLANS;
    res.json({ plans });
  });

  app.get('/api/appearance', async (_req, res) => {
    try {
      const saved = await prisma.appearanceSettings.findUnique({ where: { id: 'global' } });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ settings: saved?.settings ?? DEFAULT_APPEARANCE });
    } catch {
      res.status(503).json({ code: 'appearance_unavailable' });
    }
  });

  app.get('/api/payment-methods', async (_req, res) => {
    const methods = await prisma.paymentMethod.findMany({ where: { enabled: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, key: true, name: true, provider: true, currency: true, instructions: true, accountName: true, accountRef: true } });
    res.json({ methods });
  });

  app.post('/api/payments', requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({ planId: z.enum(['STARTER', 'BUSINESS', 'PRO']), paymentMethodId: z.string().min(1).max(100), reference: z.string().min(3).max(160), proofUrl: z.string().url().max(1000).optional() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_payment_submission' }); return; }
    const method = await prisma.paymentMethod.findFirst({ where: { id: parsed.data.paymentMethodId, enabled: true } });
    const plan = await prisma.planConfiguration.findUnique({ where: { planId: parsed.data.planId } });
    if (!method || !plan || !plan.enabled) { res.status(400).json({ code: 'plan_or_method_unavailable' }); return; }
    const payment = await prisma.paymentRecord.create({ data: { userId: req.actor!.uid, planId: plan.planId, amountUsd: plan.priceUsd, currency: method.currency, paymentMethodId: method.id, reference: parsed.data.reference, proofUrl: parsed.data.proofUrl } });
    res.status(201).json({ payment: { id: payment.id, status: payment.status, amountUsd: payment.amountUsd, currency: payment.currency } });
  });

  app.get('/api/billing/me', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.actor?.uid || 'guest';
      const billing = await getBillingStatus(userId);
      res.setHeader('Cache-Control', 'no-store');
      res.json(billing);
    } catch (error) {
      recordError('/api/billing/me', 'billing_unavailable', error instanceof Error ? error.message : 'Billing status unavailable');
      res.status(503).json({ code: 'billing_unavailable', message: 'Subscription status is temporarily unavailable.' });
    }
  });

  app.get('/api/ai/skills', (_req, res) => {
    res.json({ skills: listSkills() });
  });

  app.post(
    '/api/ai/skills/execute',
    aiRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const parsed = skillExecuteInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid skillId and prompt are required.',
          issues: parsed.error.issues,
        });
        return;
      }

      const { skillId, prompt, language, level } = parsed.data;
      const skill = getSkillById(skillId);
      if (!skill) {
        res.status(404).json({ code: 'not_found', message: 'Skill not found.' });
        return;
      }
      if (!skill.enabled) {
        res.status(403).json({
          code: 'skill_disabled',
          message: `${skill.name} is currently disabled by an administrator.`,
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: 'missing_api_key',
          message: 'Gemini API key is not configured on the server.',
        });
        return;
      }

      const startMs = Date.now();
      const actorUid = req.actor?.uid || 'guest';
      const cleanPrompt = sanitizePlainText(prompt, 6000);
      let skillTokenReservationId: string | undefined;
      let skillOutputBudget = 2048;
      try {
        const reservation = await reserveTrialTokens(actorUid, 'gemini', 'gemini-2.5-flash', estimateTokensFromText(cleanPrompt), skillOutputBudget);
        if (!reservation.allowed) {
          res.status(402).json({
            code: reservation.code || 'trial_limit_reached',
            message: reservation.code === 'trial_expired'
              ? 'Your 3-day free trial has ended. Choose a paid HUSH plan to continue.'
              : 'You have reached the 10,000-token free-trial limit shared across all AI providers and models.',
          });
          return;
        }
        skillTokenReservationId = reservation.reservationId;
        skillOutputBudget = reservation.maxOutputTokens || skillOutputBudget;
      } catch (billingError) {
        res.status(503).json({ code: 'billing_unavailable', message: 'HUSH could not verify your token allowance.' });
        return;
      }
      const knowledgeHits = await searchKnowledgeBase(cleanPrompt, 3);
      const ragText = knowledgeHits
        .map(
          (h) =>
            `[${h.agency} | ${h.verified ? 'Verified' : 'Unverified Review Needed'}${h.sourceUrl ? ` | ${h.sourceUrl}` : ''}] ${h.snippet}`
        )
        .join('\n');

      const sysInstruction = [
        `Active Skill: ${skill.code} (${skill.name})`,
        skill.instructions,
        `Safety Guardrails: ${skill.safetyGuardrails.join(' ')}`,
        level ? `Target learner level: ${level}.` : '',
        language
          ? `Preferred response language: ${language === 'rw' ? 'Kinyarwanda' : language === 'fr' ? 'French' : 'English'}.`
          : 'Respond in the same language as the user.',
        ragText ? `Retrieved Knowledge Base:\n${ragText}` : '',
        'Do not output raw **bold** asterisks. Use clean plain headings and numbered steps.',
      ]
        .filter(Boolean)
        .join('\n\n');

      try {
        let replyText = '';
        try {
          const r1 = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: cleanPrompt,
            config: { systemInstruction: sysInstruction, maxOutputTokens: skillOutputBudget },
          });
          replyText = (r1.text ?? '').trim();
        } catch (firstErr) {
          if (!shouldFallbackToBackup(firstErr)) throw firstErr;
          const r2 = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: cleanPrompt,
            config: { systemInstruction: sysInstruction, maxOutputTokens: skillOutputBudget },
          });
          replyText = (r2.text ?? '').trim();
        }

        const durationMs = Date.now() - startMs;
        if (skillTokenReservationId) {
          await settleTokenReservation(skillTokenReservationId, estimateTokensFromText(cleanPrompt), estimateTokensFromText(replyText));
          skillTokenReservationId = undefined;
        }
        logSkillExecution({
          userId: actorUid,
          skillId: skill.id,
          action: `execute:${skill.code}`,
          status: 'completed',
          durationMs,
        });
        recordUsage({
          userId: actorUid,
          provider: 'gemini',
          model: 'gemini-4-hydrogen',
          skillId: skill.id,
          promptChars: cleanPrompt.length,
          responseChars: replyText.length,
          latencyMs: durationMs,
          status: 'success',
        });

        res.json({
          skill: { id: skill.id, code: skill.code, name: skill.name },
          response: replyText,
          knowledgeHits,
          agentState:
            skill.category === 'ict' ? 'teaching' : ('success' as MascotAgentState),
          durationMs,
        });
      } catch (err) {
        if (skillTokenReservationId) { await releaseTokenReservation(skillTokenReservationId); skillTokenReservationId = undefined; }
        const mapped = mapGeminiError(err);
        const rawErr = redactSensitiveText(
          err instanceof Error ? err.message : String(err)
        );
        recordError('/api/ai/skills/execute', mapped.code, rawErr || mapped.message);
        res.status(mapped.status).json({
          code: mapped.code,
          message: mapped.message,
        });
      }
    }
  );

  // --- Voice & Mascot State Profiling ---
  app.post('/api/ai/voice', (req, res) => {
    const text =
      typeof req.body?.text === 'string'
        ? sanitizePlainText(req.body.text, 5000)
        : '';
    if (!text) {
      res.status(400).json({
        code: 'invalid_request',
        message: 'Text is required for voice language profiling.',
      });
      return;
    }
    res.json(resolveVoiceProfile(text));
  });

  // --- Knowledge Base & RAG ---
  app.get('/api/knowledge/sources', (_req, res) => {
    res.json({
      sources: listKnowledgeSources(),
      stats: getKnowledgeStats(),
    });
  });

  app.get('/api/knowledge/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? sanitizePlainText(req.query.q, 400) : '';
    const agency =
      typeof req.query.agency === 'string'
        ? sanitizePlainText(req.query.agency, 80)
        : undefined;
    if (!q) {
      res.status(400).json({ code: 'invalid_request', message: 'Query parameter q is required.' });
      return;
    }
    const hits = await searchKnowledgeBase(q, 5, agency);
    res.json({ hits });
  });

  app.post(
    '/api/knowledge/ingest',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = knowledgeIngestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid knowledge document payload is required.',
          issues: parsed.error.issues,
        });
        return;
      }

      const canVerify =
        req.actor?.role === 'super_admin' ||
        req.actor?.role === 'admin' ||
        req.actor?.role === 'trainer';
      const result = await ingestKnowledgeDocument({
        title: parsed.data.title,
        agency: parsed.data.agency,
        sourceUrl: parsed.data.sourceUrl,
        content: parsed.data.content,
        verified: canVerify ? Boolean(parsed.data.verified) : false,
        actorUid: req.actor!.uid,
      });
      res.status(201).json({
        source: result.source,
        chunksCreated: result.chunksCreated,
      });
    }
  );

  // --- ICT Learning & Training Engine ---
  app.get('/api/courses', (_req, res) => {
    res.json({ courses: listCourses() });
  });

  app.get('/api/courses/:courseId', (req, res) => {
    const course = getCourseDetail(req.params.courseId);
    if (!course) {
      res.status(404).json({ code: 'not_found', message: 'Course not found.' });
      return;
    }
    res.json({
      ...course,
      quiz: getQuizForClient(course.quiz.id),
    });
  });

  app.get('/api/lessons/:courseId', (req, res) => {
    const course = getCourseDetail(req.params.courseId);
    if (!course) {
      res.status(404).json({ code: 'not_found', message: 'Course lessons not found.' });
      return;
    }
    res.json({ courseId: course.id, title: course.title, lessons: course.lessons });
  });

  app.get('/api/quizzes/:quizId', (req, res) => {
    const quiz = getQuizForClient(req.params.quizId);
    if (!quiz) {
      res.status(404).json({ code: 'not_found', message: 'Quiz not found.' });
      return;
    }
    res.json({ quiz });
  });

  app.post('/api/assessments/submit', (req: AuthenticatedRequest, res) => {
    const parsed = assessmentSubmitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'invalid_request',
        message: 'Valid quizId and answers array are required.',
      });
      return;
    }
    const result = gradeQuizAttempt({
      quizId: parsed.data.quizId,
      answers: parsed.data.answers,
      recipientName:
        parsed.data.recipientName ||
        req.actor?.displayName ||
        'HUSH Cyber Café Worker',
    });
    if (!result) {
      res.status(404).json({ code: 'not_found', message: 'Quiz not found.' });
      return;
    }

    recordAudit({
      actorUid: req.actor?.uid || 'guest',
      action: 'submit_assessment',
      resourceType: 'assessment',
      resourceId: parsed.data.quizId,
      outcome: 'allowed',
      detail: `score=${result.score}, passed=${result.passed}`,
    });

    res.json({ result });
  });

  // --- Practice Mode (Virtual Cyber Café) ---
  app.get('/api/practice', (_req, res) => {
    res.json({ scenarios: listPracticeScenarios() });
  });

  app.post(
    '/api/practice/turn',
    aiRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const parsed = practiceTurnSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid scenarioId and transcript are required.',
        });
        return;
      }
      const scenario = getPracticeScenario(parsed.data.scenarioId);
      if (!scenario) {
        res.status(404).json({ code: 'not_found', message: 'Practice scenario not found.' });
        return;
      }
      try {
        const reply = await simulateCustomerTurn({
          scenario,
          transcript: parsed.data.transcript,
        });
        res.json({
          scenario: { id: scenario.id, title: scenario.title },
          reply,
          agentState: 'speaking' as MascotAgentState,
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        recordError('/api/practice/turn', mapped.code, mapped.message);
        res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
      }
    }
  );

  app.post(
    '/api/practice/evaluate',
    aiRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const parsed = practiceTurnSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid scenarioId and transcript are required.',
        });
        return;
      }
      const scenario = getPracticeScenario(parsed.data.scenarioId);
      if (!scenario) {
        res.status(404).json({ code: 'not_found', message: 'Practice scenario not found.' });
        return;
      }
      try {
        const evaluation = await evaluatePracticeSession({
          scenario,
          transcript: parsed.data.transcript,
        });
        recordAudit({
          actorUid: req.actor?.uid || 'guest',
          action: 'evaluate_practice_session',
          resourceType: 'practice_evaluation',
          resourceId: scenario.id,
          outcome: 'allowed',
          detail: `overall=${evaluation.overallScore}`,
        });
        res.json({
          evaluation,
          agentState:
            evaluation.overallScore >= 70
              ? ('success' as MascotAgentState)
              : ('teaching' as MascotAgentState),
        });
      } catch (err) {
        const mapped = mapGeminiError(err);
        recordError('/api/practice/evaluate', mapped.code, mapped.message);
        res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
      }
    }
  );

  // --- Digital Service Directory ---
  app.get('/api/services', (_req, res) => {
    res.json({
      govGuides: GOV_SERVICES_DIRECTORY,
      itCatalog: IT_EQUIPMENT_CATALOG,
      skillsCount: listSkills().length,
    });
  });

  // --- Document Studio (PDF Generation & OCR) ---
  app.post(
    '/api/documents/generate-pdf',
    aiRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const parsed = generatePdfSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid PDF document title and template kind are required.',
          issues: parsed.error.issues,
        });
        return;
      }

      if (
        parsed.data.kind === 'image_to_pdf' &&
        !parsed.data.imageDataUrl?.startsWith('data:image/')
      ) {
        res.status(400).json({
          code: 'invalid_image',
          message: 'A PNG or JPEG data URL is required for Image-to-PDF conversion.',
        });
        return;
      }

      try {
        const pdf = await generatePdfDocument({
          kind: parsed.data.kind,
          title: sanitizePlainText(parsed.data.title, 120),
          bodyText: sanitizePlainText(parsed.data.bodyText, 25000),
          authorName: parsed.data.authorName
            ? sanitizePlainText(parsed.data.authorName, 120)
            : undefined,
          imageDataUrl: parsed.data.imageDataUrl,
        });
        recordAudit({
          actorUid: req.actor?.uid || 'guest',
          action: 'generate_pdf_document',
          resourceType: 'file_asset',
          resourceId: pdf.fileName,
          outcome: 'allowed',
          detail: `kind=${parsed.data.kind}, bytes=${pdf.byteLength}`,
        });
        res.json(pdf);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PDF generation failed.';
        recordError('/api/documents/generate-pdf', 'pdf_error', msg);
        res.status(400).json({ code: 'pdf_error', message: msg });
      }
    }
  );

  app.post(
    '/api/documents/extract',
    aiRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const parsed = extractDocSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Valid fileName and mimeType are required.',
        });
        return;
      }
      try {
        const result = await extractDocumentContent(parsed.data);
        recordAudit({
          actorUid: req.actor?.uid || 'guest',
          action: 'extract_document_ocr',
          resourceType: 'file_asset',
          resourceId: parsed.data.fileName,
          outcome: 'allowed',
          detail: `lang=${result.detectedLanguage}, chars=${result.extractedText.length}`,
        });
        res.json(result);
      } catch (err) {
        const mapped = mapGeminiError(err);
        recordError('/api/documents/extract', mapped.code, mapped.message);
        res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
      }
    }
  );

  // --- Analytics & Admin Console ---
  app.get('/api/analytics', requireAuth, (req: AuthenticatedRequest, res) => {
    const isElevated =
      req.actor?.role === 'super_admin' ||
      req.actor?.role === 'admin' ||
      req.actor?.role === 'trainer';
    const overview = getMonitoringOverview(isElevated ? undefined : req.actor?.uid);
    res.json({
      scope: isElevated ? 'platform' : 'user',
      totalRequests: overview.totalRequests,
      avgLatencyMs: overview.avgLatencyMs,
      estimatedTokens: overview.estimatedTokens,
      bySkill: overview.bySkill,
      recentExecutions: getSkillExecutions(
        isElevated ? undefined : req.actor?.uid
      ),
    });
  });


  app.get('/api/admin/users', requireRole(['super_admin', 'admin']), async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : '';
    const where = search ? { OR: [{ email: { contains: search, mode: 'insensitive' as const } }, { displayName: { contains: search, mode: 'insensitive' as const } }] } : {};
    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, select: { id: true, email: true, displayName: true, roleId: true, accountStatus: true, createdAt: true } }),
      prisma.user.count({ where }),
    ]);
    const usage = await prisma.tokenUsage.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) }, status: { in: ['reserved', 'settled'] } }, _sum: { totalTokens: true } });
    const subscriptions = await prisma.userSubscription.findMany({ where: { userId: { in: users.map((u) => u.id) } } });
    const usageByUser = new Map(usage.map((item) => [item.userId, item._sum.totalTokens ?? 0]));
    const planByUser = new Map(subscriptions.map((item) => [item.userId, item]));
    res.json({ users: users.map((user) => ({ ...user, usedTokens: usageByUser.get(user.id) ?? 0, subscription: planByUser.get(user.id) ?? null })), total, page, pageSize });
  });

  app.patch('/api/admin/users/:userId/plan', requireRole(['super_admin', 'admin']), async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ planId: z.enum(['FREE_TRIAL', 'STARTER', 'BUSINESS', 'PRO']), status: z.enum(['active', 'suspended', 'expired']).default('active') }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_plan_assignment' }); return; }
    if (parsed.data.planId !== 'FREE_TRIAL') {
      const configured = await prisma.planConfiguration.findUnique({ where: { planId: parsed.data.planId } });
      if (!configured?.enabled) { res.status(400).json({ code: 'plan_not_configured' }); return; }
    }
    const now = new Date();
    const subscription = await prisma.userSubscription.upsert({
      where: { userId: req.params.userId },
      create: { userId: req.params.userId, plan: parsed.data.planId, status: parsed.data.status, trialStartedAt: now, trialEndsAt: new Date(now.getTime() + 3 * 86400000), periodStart: parsed.data.planId === 'FREE_TRIAL' ? null : now, periodEnd: parsed.data.planId === 'FREE_TRIAL' ? null : new Date(now.getTime() + 30 * 86400000) },
      update: { plan: parsed.data.planId, status: parsed.data.status, periodStart: parsed.data.planId === 'FREE_TRIAL' ? null : now, periodEnd: parsed.data.planId === 'FREE_TRIAL' ? null : new Date(now.getTime() + 30 * 86400000) },
    });
    recordAudit({ actorUid: req.actor!.uid, action: 'admin_assign_plan', resourceType: 'subscription', resourceId: req.params.userId, outcome: 'allowed', detail: parsed.data.planId });
    res.json({ subscription });
  });

  app.get('/api/admin/payments', requireRole(['super_admin', 'admin']), async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const payments = await prisma.paymentRecord.findMany({
      where: status && ['pending', 'approved', 'rejected'].includes(status) ? { status } : {},
      include: { user: { select: { email: true, displayName: true } }, paymentMethod: { select: { name: true, provider: true } } },
      orderBy: { submittedAt: 'desc' }, take: 200,
    });
    res.json({ payments });
  });

  app.post('/api/admin/payments/:paymentId/review', requireRole(['super_admin', 'admin']), async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ decision: z.enum(['approved', 'rejected']), note: z.string().max(500).optional() }).safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_payment_review' }); return; }
    const payment = await prisma.paymentRecord.findUnique({ where: { id: req.params.paymentId } });
    if (!payment || payment.status !== 'pending') { res.status(404).json({ code: 'pending_payment_not_found' }); return; }
    const updated = await prisma.$transaction(async (tx) => {
      const reviewed = await tx.paymentRecord.update({ where: { id: payment.id }, data: { status: parsed.data.decision, reviewedAt: new Date(), reviewedBy: req.actor!.uid, adminNote: parsed.data.note || null } });
      if (parsed.data.decision === 'approved') {
        const now = new Date();
        await tx.userSubscription.upsert({
          where: { userId: payment.userId },
          create: { userId: payment.userId, plan: payment.planId, status: 'active', trialStartedAt: now, trialEndsAt: now, periodStart: now, periodEnd: new Date(now.getTime() + 30 * 86400000) },
          update: { plan: payment.planId, status: 'active', periodStart: now, periodEnd: new Date(now.getTime() + 30 * 86400000) },
        });
      }
      return reviewed;
    });
    recordAudit({ actorUid: req.actor!.uid, action: 'review_payment', resourceType: 'payment', resourceId: payment.id, outcome: 'allowed', detail: parsed.data.decision });
    res.json({ payment: updated });
  });

  app.get('/api/admin/payment-methods', requireRole(['super_admin', 'admin']), async (_req, res) => {
    res.json({ methods: await prisma.paymentMethod.findMany({ orderBy: { sortOrder: 'asc' } }) });
  });

  app.post('/api/admin/payment-methods', requireRole(['super_admin', 'admin']), async (req, res) => {
    const parsed = paymentMethodSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_payment_method' }); return; }
    const method = await prisma.paymentMethod.create({ data: parsed.data });
    res.status(201).json({ method });
  });

  app.patch('/api/admin/payment-methods/:methodId', requireRole(['super_admin', 'admin']), async (req, res) => {
    const parsed = paymentMethodSchema.partial().safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_payment_method' }); return; }
    const method = await prisma.paymentMethod.update({ where: { id: req.params.methodId }, data: parsed.data });
    res.json({ method });
  });

  app.delete('/api/admin/payment-methods/:methodId', requireRole(['super_admin', 'admin']), async (req, res) => {
    await prisma.paymentMethod.delete({ where: { id: req.params.methodId } });
    res.status(204).end();
  });

  app.get('/api/admin/plans', requireRole(['super_admin', 'admin']), async (_req, res) => {
    const defaults = [
      { planId: 'STARTER', name: 'Starter', priceUsd: 10 },
      { planId: 'BUSINESS', name: 'Business', priceUsd: 40 },
      { planId: 'PRO', name: 'Pro', priceUsd: 100 },
    ];
    for (const item of defaults) await prisma.planConfiguration.upsert({ where: { planId: item.planId }, create: { ...item, monthlyTokenLimit: null, updatedBy: 'system' }, update: {} });
    res.json({ plans: await prisma.planConfiguration.findMany({ orderBy: { priceUsd: 'asc' } }) });
  });

  app.patch('/api/admin/plans/:planId', requireRole(['super_admin', 'admin']), async (req: AuthenticatedRequest, res) => {
    const parsed = z.object({ name: z.string().min(2).max(60).optional(), priceUsd: z.number().min(0).max(100000).optional(), monthlyTokenLimit: z.number().int().min(1).max(1000000000).nullable().optional(), enabled: z.boolean().optional() }).safeParse(req.body);
    if (!parsed.success || !['STARTER', 'BUSINESS', 'PRO'].includes(req.params.planId)) { res.status(400).json({ code: 'invalid_plan_config' }); return; }
    const plan = await prisma.planConfiguration.update({ where: { planId: req.params.planId }, data: { ...parsed.data, updatedBy: req.actor!.uid } });
    res.json({ plan });
  });

  app.put('/api/admin/appearance', requireRole(['super_admin', 'admin']), async (req: AuthenticatedRequest, res) => {
    const parsed = appearanceSchema.safeParse(req.body?.settings);
    if (!parsed.success) { res.status(400).json({ code: 'invalid_appearance_settings', issues: parsed.error.issues }); return; }
    const saved = await prisma.appearanceSettings.upsert({ where: { id: 'global' }, create: { id: 'global', settings: parsed.data, updatedBy: req.actor!.uid }, update: { settings: parsed.data, updatedBy: req.actor!.uid } });
    recordAudit({ actorUid: req.actor!.uid, action: 'update_appearance', resourceType: 'appearance', resourceId: 'global', outcome: 'allowed' });
    res.json({ settings: saved.settings });
  });

  app.get(
    '/api/admin/overview',
    requireRole(['super_admin', 'admin', 'trainer']),
    (_req, res) => {
      res.json({
        monitoring: getMonitoringOverview(),
        providerStatus: getProviderStatus(),
        skills: listSkills(),
        knowledgeStats: getKnowledgeStats(),
        recentExecutions: getSkillExecutions(),
      });
    }
  );

  app.patch(
    '/api/admin/config',
    requireRole(['super_admin', 'admin']),
    (req: AuthenticatedRequest, res) => {
      const parsed = adminConfigPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Invalid system configuration payload.',
          issues: parsed.error.issues,
        });
        return;
      }
      const nextCfg = updateSystemConfig(parsed.data, req.actor!.uid);
      res.json({ systemConfig: nextCfg });
    }
  );

  app.patch(
    '/api/admin/skills/:skillId',
    requireRole(['super_admin', 'admin', 'trainer']),
    (req: AuthenticatedRequest, res) => {
      const parsed = adminSkillPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'invalid_request',
          message: 'Invalid skill configuration payload.',
        });
        return;
      }
      const updated = updateSkillConfig(
        req.params.skillId,
        parsed.data,
        req.actor!.uid
      );
      if (!updated) {
        res.status(404).json({ code: 'not_found', message: 'Skill not found.' });
        return;
      }
      res.json({ skill: updated });
    }
  );

  // --- Primary Streaming Chat Endpoint (plus /api/ai/chat alias) ---
  const handleStreamingChat = async (
    req: AuthenticatedRequest,
    res: express.Response
  ) => {
    const body = req.body as ChatRequestBody | undefined;
    const messages = body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({
        code: 'invalid_request',
        message: 'A non-empty messages array is required.',
      });
      return;
    }

    const sysCfg = getSystemConfig();
    if (
      sysCfg.maintenanceMode &&
      req.actor?.role !== 'super_admin' &&
      req.actor?.role !== 'admin'
    ) {
      res.status(503).json({
        code: 'maintenance_mode',
        message: 'HUSH is briefly in maintenance mode. Please try again shortly.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const actorUid = req.actor?.uid || 'guest';
    const serviceRole: HushServiceRole = body?.serviceRole ?? 'auto';
    const deliveryMode: ResponseDeliveryMode = body?.deliveryMode ?? 'direct';
    const responseStyle =
      body?.tools?.responseStyle === 'detailed' ? 'detailed' : 'concise';
    const showReasoning = Boolean(body?.tools?.showReasoning);
    const clarifyQuestions =
      (Boolean(body?.tools?.clarifyQuestions) || deliveryMode === 'clarify') &&
      !body?.isClarificationFollowup;

    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    const lastUserText = lastUserMsg?.text ?? '';
    const hasAttachments = Boolean(
      lastUserMsg?.attachments && lastUserMsg.attachments.length > 0
    );
    const interactionMode: PromptInteractionMode = classifyPromptMode({
      text: lastUserText,
      serviceRole,
      deliveryMode,
      clarifyQuestions,
      hasAttachments,
    });
    sendSseEvent(res, { type: 'intent_mode', mode: interactionMode });

    const resolvedSkillId =
      body?.skillId && getSkillById(body.skillId)
        ? body.skillId
        : resolveSkillIdFromServiceRole(serviceRole, lastUserText);
    const activeSkill = getSkillById(resolvedSkillId);

    if (activeSkill && !activeSkill.enabled) {
      sendSseEvent(res, {
        type: 'agent_state',
        state: 'error',
      });
      sendSseEvent(res, {
        type: 'error',
        code: 'skill_disabled',
        message: `${activeSkill.name} is currently disabled by an administrator.`,
      });
      res.end();
      return;
    }

    const providerStatus = getProviderStatus();

    // Fast, clean conversational path: no thinking banner or intermediate task steps
    if (interactionMode === 'conversation') {
      const chatSystemInstruction = [
        'You are HUSH, a friendly, helpful AI assistant and digital guide for Cyber Café teams and users in Rwanda.',
        'Respond naturally in the exact language the user writes in (such as Kinyarwanda, English, or French).',
        'If the user greets you or asks what you do, reply warmly and briefly explain the areas you help with (ICT skills, tech troubleshooting, Irembo/RRA/EjoHeza/RSSB services, documents, coding/ERM/LC-OS, IT market, and bookings).',
        'Keep conversational replies natural, warm, and concise without **bold** asterisks or ### headings.',
      ].join('\n\n');

      const startMs = Date.now();
      let chatChars = 0;
      const estimatedInputTokens = estimateTokensFromText(messages.map((message) => message.text).join('\n'));
      const selectedProviderForBilling = body?.provider || 'auto';
      const selectedModelForBilling = typeof body?.model === 'string' ? body.model : 'auto';
      let tokenReservationId: string | undefined;
      let reservedOutputTokens = 4096;
      try {
        const reservation = await reserveTrialTokens(
          actorUid,
          selectedProviderForBilling,
          selectedModelForBilling,
          estimatedInputTokens,
          4096,
        );
        if (!reservation.allowed) {
          sendSseEvent(res, {
            type: 'error',
            code: reservation.code || 'trial_limit_reached',
            message: reservation.code === 'trial_expired'
              ? 'Your 3-day free trial has ended. Choose a paid HUSH plan to continue.'
              : 'You have reached the 10,000-token free-trial limit shared across all AI providers and models.',
          });
          res.end();
          return;
        }
        tokenReservationId = reservation.reservationId;
        reservedOutputTokens = reservation.maxOutputTokens || 4096;
      } catch (billingError) {
        recordError('/api/chat', 'billing_unavailable', billingError instanceof Error ? billingError.message : 'Token reservation failed');
        sendSseEvent(res, { type: 'error', code: 'billing_unavailable', message: 'HUSH could not verify your token allowance. Please try again shortly.' });
        res.end();
        return;
      }
      const configuredGatewayProviders = getAvailableProviders().filter((provider) => provider.configured);
      const requestedOrder = (process.env.HUSH_PROVIDER_ORDER || '')
        .split(',')
        .map((provider) => provider.trim())
        .filter((provider): provider is ProviderId =>
          ['gemini', 'openai', 'anthropic', 'nvidia', 'openrouter', 'grok', 'groq', 'deepseek'].includes(provider)
        );
      const gatewayOrder = requestedOrder.length
        ? requestedOrder
        : configuredGatewayProviders.map((provider) => provider.id);
      const selectedProvider = body?.provider;
      const selectedModel = typeof body?.model === 'string' ? body.model.trim() : '';
      const selectedProviderInfo = getAvailableProviders().find((item) => item.id === selectedProvider);
      const selectionIsValid = Boolean(selectedProviderInfo?.configured && selectedModel && selectedProviderInfo.models.includes(selectedModel));
      if (selectionIsValid && selectedProvider) {
        try {
          const result = await callProvider({
            provider: selectedProvider,
            model: selectedModel,
            system: chatSystemInstruction,
            messages: messages.map((message) => ({ role: message.role, content: message.text })),
            temperature: 0.4,
            maxTokens: reservedOutputTokens,
          });
          if (tokenReservationId) {
            await settleTokenReservation(
              tokenReservationId,
              result.inputTokens ?? estimatedInputTokens,
              result.outputTokens ?? estimateTokensFromText(result.text),
            );
            tokenReservationId = undefined;
          }
          sendSseEvent(res, { type: 'agent_state', state: 'speaking' });
          for (let i = 0; i < result.text.length; i += 48) {
            const delta = result.text.slice(i, i + 48);
            chatChars += delta.length;
            sendSseEvent(res, { type: 'delta', text: delta });
          }
          recordUsage({
            userId: actorUid,
            provider: result.provider,
            model: result.model,
            skillId: resolvedSkillId,
            promptChars: lastUserText.length,
            responseChars: chatChars,
            latencyMs: result.latencyMs,
            status: 'success',
          });
          sendSseEvent(res, { type: 'reasoning', text: `Provider: ${result.provider} · Model: ${result.model}` });
          sendSseEvent(res, { type: 'agent_state', state: 'success' });
          sendSseEvent(res, { type: 'done' });
          res.end();
          return;
        } catch (gatewayError) {
          if (tokenReservationId) { await releaseTokenReservation(tokenReservationId); tokenReservationId = undefined; }
          recordError('/api/chat', 'selected_provider_error', gatewayError instanceof Error ? gatewayError.message : 'Selected provider failed');
          sendSseEvent(res, { type: 'agent_state', state: 'error' });
          sendSseEvent(res, { type: 'error', code: 'selected_provider_error', message: gatewayError instanceof Error ? gatewayError.message : 'The selected AI model could not respond.' });
          res.end();
          return;
        }
      } else if (gatewayOrder.length > 0) {
        try {
          const result = await callProviderWithFallback({ providers: gatewayOrder, system: chatSystemInstruction, messages: messages.map((message) => ({ role: message.role, content: message.text })), temperature: 0.4, maxTokens: reservedOutputTokens });
          if (tokenReservationId) {
            await settleTokenReservation(
              tokenReservationId,
              result.inputTokens ?? estimatedInputTokens,
              result.outputTokens ?? estimateTokensFromText(result.text),
            );
            tokenReservationId = undefined;
          }
          sendSseEvent(res, { type: 'agent_state', state: 'speaking' });
          for (let i = 0; i < result.text.length; i += 48) { const delta = result.text.slice(i, i + 48); chatChars += delta.length; sendSseEvent(res, { type: 'delta', text: delta }); }
          recordUsage({ userId: actorUid, provider: result.provider, model: result.model, skillId: resolvedSkillId, promptChars: lastUserText.length, responseChars: chatChars, latencyMs: result.latencyMs, status: 'success' });
          sendSseEvent(res, { type: 'reasoning', text: `Provider: ${result.provider} · Model: ${result.model}` });
          sendSseEvent(res, { type: 'agent_state', state: 'success' }); sendSseEvent(res, { type: 'done' }); res.end(); return;
        } catch (gatewayError) {
          recordError('/api/chat', 'provider_gateway_fallback', gatewayError instanceof Error ? gatewayError.message : 'Provider gateway failed');
          // Continue through the legacy Gemini/OpenAI path if its credentials are available.
        }
      }

      if (providerStatus.activeProvider === 'openai' && isOpenAIConfigured()) {
        try {
          sendSseEvent(res, { type: 'agent_state', state: 'speaking' });
          const text = await callOpenAIChatAdapter({
            systemInstruction: chatSystemInstruction,
            messages: messages.map((m) => ({ role: m.role, text: m.text })),
          });
          if (tokenReservationId) {
            await settleTokenReservation(tokenReservationId, estimatedInputTokens, estimateTokensFromText(text));
            tokenReservationId = undefined;
          }
          chatChars = text.length;
          for (let i = 0; i < text.length; i += 48) {
            sendSseEvent(res, { type: 'delta', text: text.slice(i, i + 48) });
          }
          recordUsage({
            userId: actorUid,
            provider: 'openai',
            model: 'gpt-4o-mini',
            skillId: resolvedSkillId,
            promptChars: lastUserText.length,
            responseChars: chatChars,
            latencyMs: Date.now() - startMs,
            status: 'success',
          });
          sendSseEvent(res, { type: 'agent_state', state: 'success' });
          sendSseEvent(res, { type: 'done' });
          res.end();
          return;
        } catch (err) {
          if (tokenReservationId) { await releaseTokenReservation(tokenReservationId); tokenReservationId = undefined; }
          const msg = err instanceof Error ? err.message : 'OpenAI error';
          recordError('/api/chat', 'openai_error', msg);
          sendSseEvent(res, { type: 'agent_state', state: 'error' });
          sendSseEvent(res, { type: 'error', code: 'upstream_error', message: msg });
          res.end();
          return;
        }
      }

      const ai = getGeminiClient();
      if (!ai) {
        if (tokenReservationId) { await releaseTokenReservation(tokenReservationId); tokenReservationId = undefined; }
        sendSseEvent(res, { type: 'agent_state', state: 'error' });
        sendSseEvent(res, {
          type: 'error',
          code: 'missing_api_key',
          message:
            'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to chat.',
        });
        res.end();
        return;
      }

      let activeModel = resolveModelName(body?.model ?? sysCfg.defaultModel);
      try {
        const contents = toGeminiContents(messages);
        let stream;
        try {
          stream = await ai.models.generateContentStream({
            model: activeModel,
            contents,
            config: {
              systemInstruction: chatSystemInstruction,
            },
          });
        } catch (firstErr) {
          if (!shouldFallbackToBackup(firstErr)) throw firstErr;
          activeModel = 'gemini-3.5-flash-lite';
          stream = await ai.models.generateContentStream({
            model: activeModel,
            contents,
            config: {
              systemInstruction: chatSystemInstruction,
            },
          });
        }

        sendSseEvent(res, { type: 'agent_state', state: 'speaking' });
        for await (const chunk of stream) {
          if (abortController.signal.aborted) break;
          const delta = chunk.text;
          if (delta) {
            chatChars += delta.length;
            sendSseEvent(res, { type: 'delta', text: delta });
          }
        }

        if (!abortController.signal.aborted) {
          if (tokenReservationId) {
            await settleTokenReservation(tokenReservationId, estimatedInputTokens, estimateTokensFromText(' '.repeat(chatChars)));
            tokenReservationId = undefined;
          }
          recordUsage({
            userId: actorUid,
            provider: 'gemini',
            model: activeModel,
            skillId: resolvedSkillId,
            promptChars: lastUserText.length,
            responseChars: chatChars,
            latencyMs: Date.now() - startMs,
            status: 'success',
          });
          sendSseEvent(res, { type: 'agent_state', state: 'success' });
          sendSseEvent(res, { type: 'done' });
        }
        res.end();
        return;
      } catch (err) {
        if (tokenReservationId) { await releaseTokenReservation(tokenReservationId); tokenReservationId = undefined; }
        if (abortController.signal.aborted) {
          res.end();
          return;
        }
        const mapped = mapGeminiError(err);
        const rawErr = redactSensitiveText(
          err instanceof Error ? err.message : String(err)
        );
        recordError('/api/chat', mapped.code, rawErr || mapped.message);
        sendSseEvent(res, { type: 'agent_state', state: 'error' });
        sendSseEvent(res, {
          type: 'error',
          code: mapped.code,
          message: mapped.message,
        });
        res.end();
        return;
      }
    }

    if (providerStatus.activeProvider === 'openai' && isOpenAIConfigured()) {
      const startMs = Date.now();
      try {
        sendSseEvent(res, { type: 'agent_state', state: 'thinking' });
        sendSseEvent(res, {
          type: 'action',
          step: 'thinking',
          label: "I'm thinking & analyzing your task...",
        });
        sendSseEvent(res, {
          type: 'action',
          step: 'skill_route',
          label: `Activating ${activeSkill?.code || 'HUSH'} (${activeSkill?.name || serviceRole})...`,
        });
        sendSseEvent(res, {
          type: 'action',
          step: 'rag_lookup',
          label: 'Searching HUSH verified knowledge base...',
        });
        const ragHits = await searchKnowledgeBase(lastUserText, 3);
        sendSseEvent(res, {
          type: 'action',
          step: 'rag_result',
          label:
            ragHits.length > 0
              ? `Grounded with ${ragHits.length} verified knowledge record${ragHits.length === 1 ? '' : 's'}...`
              : 'No exact local RAG match; drafting from skill rules...',
        });
        const ragContextText = ragHits
          .map(
            (h) =>
              `- [${h.agency} | ${h.verified ? 'Verified' : 'Unverified Review Needed'}] ${h.snippet}`
          )
          .join('\n');
        const systemInstruction = buildSystemInstruction({
          serviceRole,
          deliveryMode,
          responseStyle,
          skillId: resolvedSkillId,
          ragContextText,
        });
        sendSseEvent(res, {
          type: 'action',
          step: 'drafting',
          label: `Running ${activeSkill?.name || 'HUSH'} via OpenAI...`,
        });
        const text = await callOpenAIChatAdapter({
          systemInstruction,
          messages: messages.map((m) => ({ role: m.role, text: m.text })),
        });
        sendSseEvent(res, { type: 'agent_state', state: 'speaking' });
        for (let i = 0; i < text.length; i += 48) {
          sendSseEvent(res, { type: 'delta', text: text.slice(i, i + 48) });
        }
        const elapsed = Date.now() - startMs;
        recordUsage({
          userId: actorUid,
          provider: 'openai',
          model: 'gpt-4o-mini',
          skillId: resolvedSkillId,
          promptChars: lastUserText.length,
          responseChars: text.length,
          latencyMs: elapsed,
          status: 'success',
        });
        sendSseEvent(res, {
          type: 'reasoning',
          text: `Skill: ${activeSkill?.name || resolvedSkillId} · Answered in ${(elapsed / 1000).toFixed(1)}s.`,
        });
        sendSseEvent(res, { type: 'agent_state', state: 'success' });
        sendSseEvent(res, { type: 'done' });
        res.end();
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'OpenAI error';
        recordError('/api/chat', 'openai_error', msg);
        sendSseEvent(res, { type: 'agent_state', state: 'error' });
        sendSseEvent(res, { type: 'error', code: 'upstream_error', message: msg });
        res.end();
        return;
      }
    }

    const ai = getGeminiClient();
    if (!ai) {
      sendSseEvent(res, { type: 'agent_state', state: 'error' });
      sendSseEvent(res, {
        type: 'error',
        code: 'missing_api_key',
        message:
          'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to chat.',
      });
      res.end();
      return;
    }

    const modelName = resolveModelName(body?.model ?? sysCfg.defaultModel);
    const startMs = Date.now();
    let totalResponseChars = 0;

    try {
      sendSseEvent(res, { type: 'agent_state', state: 'thinking' });
      sendSseEvent(res, {
        type: 'action',
        step: 'thinking',
        label: "I'm thinking & analyzing your task...",
      });

      const detectedLang = detectTextLanguage(lastUserText).toUpperCase();
      sendSseEvent(res, {
        type: 'action',
        step: 'skill_route',
        label: `Activating ${activeSkill?.code || 'HUSH'} (${activeSkill?.name || serviceRole}) · ${detectedLang}...`,
      });

      const contents = toGeminiContents(messages);

      sendSseEvent(res, {
        type: 'action',
        step: 'collecting',
        label: 'Collecting task requirements & conversation context...',
      });

      sendSseEvent(res, {
        type: 'action',
        step: 'rag_lookup',
        label: 'Searching HUSH verified knowledge base...',
      });

      const ragHits = lastUserText.trim()
        ? await searchKnowledgeBase(lastUserText, 3)
        : [];
      const ragContextText = ragHits
        .map(
          (h) =>
            `- [${h.agency} | ${h.verified ? 'Verified' : 'Unverified Review Needed'}${h.sourceUrl ? ` | ${h.sourceUrl}` : ''}] ${h.snippet}`
        )
        .join('\n');

      const systemInstruction = buildSystemInstruction({
        serviceRole,
        deliveryMode,
        responseStyle,
        skillId: resolvedSkillId,
        ragContextText,
      });

      sendSseEvent(res, {
        type: 'action',
        step: 'rag_result',
        label:
          ragHits.length > 0
            ? `Grounded with ${ragHits.length} verified knowledge record${ragHits.length === 1 ? '' : 's'}...`
            : 'No exact local RAG match; consulting live tools & directories...',
      });

      if (clarifyQuestions) {
        sendSseEvent(res, {
          type: 'action',
          step: 'planning',
          label: 'Preparing guided question picker...',
        });

        const clarifyPromptInstruction = [
          systemInstruction,
          'Before writing a full plan or solution, generate 2 concise, genuinely helpful multiple-choice clarifying questions tailored to the user request.',
          'Each question must have 3 or 4 short options with a title and short subtitle.',
          'Also provide a short 1-sentence introText and a 1-sentence reasoningSummary explaining why these choices matter.',
        ].join(' ');

        const clarifySchema = {
          type: Type.OBJECT,
          properties: {
            reasoningSummary: {
              type: Type.STRING,
              description: 'One concise sentence explaining what was analyzed.',
            },
            introText: {
              type: Type.STRING,
              description:
                'A brief warm intro sentence before presenting the questions.',
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: {
                    type: Type.STRING,
                    description: 'The clarifying question.',
                  },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        subtitle: { type: Type.STRING },
                      },
                      required: ['title', 'subtitle'],
                    },
                  },
                },
                required: ['prompt', 'options'],
              },
            },
          },
          required: ['reasoningSummary', 'introText', 'questions'],
        };

        let clarifyResponse;
        try {
          clarifyResponse = await ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction: clarifyPromptInstruction,
              responseMimeType: 'application/json',
              thinkingConfig:
                modelName === 'gemini-4-hydrogen'
                  ? { thinkingLevel: ThinkingLevel.LOW }
                  : undefined,
              responseSchema: clarifySchema,
            },
          });
        } catch (clarifyErr) {
          if (!shouldFallbackToBackup(clarifyErr)) throw clarifyErr;
          clarifyResponse = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents,
            config: {
              systemInstruction: clarifyPromptInstruction,
              responseMimeType: 'application/json',
              responseSchema: clarifySchema,
            },
          });
        }

        if (abortController.signal.aborted) {
          res.end();
          return;
        }

        const rawClarify = (clarifyResponse.text ?? '{}')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/```$/i, '')
          .trim();
        let parsed: {
          reasoningSummary?: string;
          introText?: string;
          questions?: Array<{
            prompt: string;
            options: Array<{ title: string; subtitle: string }>;
          }>;
        } = {};
        try {
          parsed = JSON.parse(rawClarify || '{}');
        } catch {
          const objMatch = rawClarify.match(/\{[\s\S]*\}/);
          if (objMatch) {
            try {
              parsed = JSON.parse(objMatch[0]);
            } catch {
              parsed = {};
            }
          }
        }

        if (parsed.reasoningSummary) {
          sendSseEvent(res, {
            type: 'reasoning',
            text: parsed.reasoningSummary,
          });
        }
        if (parsed.introText) {
          totalResponseChars += parsed.introText.length;
          sendSseEvent(res, { type: 'delta', text: parsed.introText });
        }
        if (Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          sendSseEvent(res, {
            type: 'questions',
            questions: parsed.questions.slice(0, 4),
          });
        }
        sendSseEvent(res, { type: 'agent_state', state: 'success' });
        sendSseEvent(res, { type: 'done' });
        res.end();
        return;
      }

      sendSseEvent(res, {
        type: 'action',
        step: 'searching',
        label: 'Checking live web grounding & backend service tools...',
      });

      const hybridTools = [
        { googleSearch: {} },
        { functionDeclarations: HUSH_FUNCTION_DECLARATIONS },
      ];
      const localToolsOnly = [{ functionDeclarations: HUSH_FUNCTION_DECLARATIONS }];
      const hybridToolConfig = { includeServerSideToolInvocations: true };

      let activeModel = modelName;
      let activeTools: Array<Record<string, unknown>> = hybridTools;
      let activeToolConfig: { includeServerSideToolInvocations?: boolean } | undefined =
        hybridToolConfig;
      let response1;

      try {
        response1 = await ai.models.generateContent({
          model: activeModel,
          contents,
          config: {
            systemInstruction,
            tools: activeTools,
            toolConfig: activeToolConfig,
            thinkingConfig:
              activeModel === 'gemini-4-hydrogen'
                ? { thinkingLevel: ThinkingLevel.LOW }
                : undefined,
          },
        });
      } catch (firstErr) {
        if (!shouldFallbackToBackup(firstErr)) {
          throw firstErr;
        }
        sendSseEvent(res, {
          type: 'action',
          step: 'service_directory',
          label: 'Querying verified HUSH service directory & tools...',
        });
        activeTools = localToolsOnly;
        activeToolConfig = undefined;

        try {
          response1 = await ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
              systemInstruction,
              tools: activeTools,
              thinkingConfig:
                activeModel === 'gemini-4-hydrogen'
                  ? { thinkingLevel: ThinkingLevel.LOW }
                  : undefined,
            },
          });
        } catch (secondErr) {
          if (!shouldFallbackToBackup(secondErr)) {
            throw secondErr;
          }
          activeModel = 'gemini-3.5-flash-lite';
          sendSseEvent(res, {
            type: 'action',
            step: 'model_fallback',
            label: 'Switching to fast backup reasoning engine...',
          });
          response1 = await ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
              systemInstruction,
              tools: activeTools,
            },
          });
        }
      }

      if (abortController.signal.aborted) {
        res.end();
        return;
      }

      const functionCalls = response1.functionCalls;
      const previousContent = response1.candidates?.[0]?.content;
      const allSources = extractGroundingSources(response1);

      // Add RAG verified URLs when relevant
      for (const hit of ragHits) {
        if (hit.sourceUrl && !allSources.some((s) => s.uri === hit.sourceUrl)) {
          allSources.push({ title: `${hit.agency}: ${hit.title}`, uri: hit.sourceUrl });
        }
      }

      const executedTools: string[] = [];

      if (
        Array.isArray(functionCalls) &&
        functionCalls.length > 0 &&
        previousContent
      ) {
        const functionResponseParts: Array<{
          functionResponse: {
            id?: string;
            name: string;
            response: Record<string, unknown>;
          };
        }> = [];

        for (const call of functionCalls) {
          const toolName = call.name || 'backend_tool';
          executedTools.push(toolName);
          sendSseEvent(res, {
            type: 'action',
            step: `tool_${toolName}`,
            label:
              toolName === 'lookup_rag_knowledge'
                ? 'Searching verified HUSH knowledge records...'
                : inferActionLabelForTool(toolName),
          });

          const execution = await executeBackendTool(
            toolName,
            (call.args ?? {}) as Record<string, unknown>
          );
          if (execution.taskCard) {
            sendSseEvent(res, {
              type: 'task_card',
              card: execution.taskCard,
            });
          }

          functionResponseParts.push({
            functionResponse: {
              id: call.id,
              name: toolName,
              response: { result: execution.result },
            },
          });
        }

        sendSseEvent(res, {
          type: 'agent_state',
          state: activeSkill?.category === 'ict' ? 'teaching' : 'speaking',
        });
        sendSseEvent(res, {
          type: 'action',
          step: 'drafting',
          label: 'Synthesizing tool outputs into verified response...',
        });

        const stream2Contents = [
          ...contents,
          previousContent,
          {
            role: 'user',
            parts: functionResponseParts,
          },
        ];

        let stream2;
        try {
          stream2 = await ai.models.generateContentStream({
            model: activeModel,
            contents: stream2Contents,
            config: {
              systemInstruction,
              tools: activeTools,
              toolConfig: activeToolConfig,
              thinkingConfig:
                activeModel === 'gemini-4-hydrogen'
                  ? { thinkingLevel: ThinkingLevel.LOW }
                  : undefined,
            },
          });
        } catch (streamErr) {
          if (!shouldFallbackToBackup(streamErr)) throw streamErr;
          activeTools = localToolsOnly;
          activeToolConfig = undefined;
          activeModel = 'gemini-3.5-flash-lite';
          try {
            stream2 = await ai.models.generateContentStream({
              model: activeModel,
              contents: stream2Contents,
              config: {
                systemInstruction,
                tools: activeTools,
              },
            });
          } catch (streamRetryErr) {
            if (!shouldFallbackToBackup(streamRetryErr)) throw streamRetryErr;
            const summaryText = functionResponseParts
              .map(
                (p) =>
                  `Tool ${p.functionResponse.name} output: ${JSON.stringify(
                    p.functionResponse.response
                  ).slice(0, 3500)}`
              )
              .join('\n');
            stream2 = await ai.models.generateContentStream({
              model: 'gemini-3.5-flash-lite',
              contents: [
                ...contents,
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Use these verified backend tool results to answer the user accurately:\n${summaryText}`,
                    },
                  ],
                },
              ],
              config: { systemInstruction },
            });
          }
        }

        for await (const chunk of stream2) {
          if (abortController.signal.aborted) break;
          const delta = chunk.text;
          if (delta) {
            totalResponseChars += delta.length;
            sendSseEvent(res, { type: 'delta', text: delta });
          }
          const moreSources = extractGroundingSources(chunk);
          for (const src of moreSources) {
            if (!allSources.some((s) => s.uri === src.uri)) {
              allSources.push(src);
            }
          }
        }
      } else {
        sendSseEvent(res, {
          type: 'agent_state',
          state: activeSkill?.category === 'ict' ? 'teaching' : 'speaking',
        });
        sendSseEvent(res, {
          type: 'action',
          step: 'drafting',
          label: 'Composing response...',
        });

        const text = response1.text ?? '';
        if (text) {
          totalResponseChars += text.length;
          const chunkSize = 48;
          for (let i = 0; i < text.length; i += chunkSize) {
            if (abortController.signal.aborted) break;
            sendSseEvent(res, {
              type: 'delta',
              text: text.slice(i, i + chunkSize),
            });
          }
        }
      }

      if (!abortController.signal.aborted && totalResponseChars === 0) {
        const rescue = await ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents,
          config: { systemInstruction },
        });
        const rescueText = (rescue.text ?? '').trim();
        if (rescueText) {
          totalResponseChars += rescueText.length;
          sendSseEvent(res, { type: 'delta', text: rescueText });
        }
      }

      if (!abortController.signal.aborted) {
        if (allSources.length > 0) {
          sendSseEvent(res, {
            type: 'sources',
            sources: allSources.slice(0, 5),
          });
        }

        const elapsedMs = Date.now() - startMs;
        const elapsedSec = Math.max(0.2, elapsedMs / 1000).toFixed(1);
        const toolDetail =
          executedTools.length > 0
            ? ` Used backend tools (${executedTools.join(', ')}).`
            : '';
        const sourceDetail =
          allSources.length > 0
            ? ` Grounded with ${allSources.length} verified source${allSources.length === 1 ? '' : 's'}.`
            : '';
        const skillLabel = activeSkill
          ? `${activeSkill.code} (${activeSkill.name})`
          : serviceRole;
        const reasoningNote = showReasoning
          ? `Skill: ${skillLabel} · Lang: ${detectTextLanguage(lastUserText).toUpperCase()} · Mode: ${deliveryMode} (${responseStyle}) in ${elapsedSec}s.${toolDetail}${sourceDetail}`
          : `Answered in ${elapsedSec}s.${toolDetail}${sourceDetail}`;

        recordUsage({
          userId: actorUid,
          provider: 'gemini',
          model: activeModel,
          skillId: resolvedSkillId,
          promptChars: lastUserText.length,
          responseChars: totalResponseChars,
          latencyMs: elapsedMs,
          status: 'success',
        });
        logSkillExecution({
          userId: actorUid,
          skillId: resolvedSkillId,
          action: `chat:${serviceRole}`,
          status: 'completed',
          durationMs: elapsedMs,
        });

        sendSseEvent(res, { type: 'reasoning', text: reasoningNote });
        sendSseEvent(res, { type: 'agent_state', state: 'success' });
        sendSseEvent(res, { type: 'done' });
      }
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const mapped = mapGeminiError(err);
      const rawErr = redactSensitiveText(
        err instanceof Error ? err.message : String(err)
      );
      recordUsage({
        userId: actorUid,
        provider: 'gemini',
        model: modelName,
        skillId: resolvedSkillId,
        promptChars: lastUserText.length,
        responseChars: totalResponseChars,
        latencyMs: Date.now() - startMs,
        status: mapped.code === 'rate_limited' ? 'rate_limited' : 'error',
      });
      recordError('/api/chat', mapped.code, rawErr || mapped.message);
      sendSseEvent(res, { type: 'agent_state', state: 'error' });
      sendSseEvent(res, {
        type: 'error',
        code: mapped.code,
        message: mapped.message,
      });
      res.end();
    }
  };

  app.post('/api/chat', aiRateLimiter, handleStreamingChat);
  app.post('/api/ai/chat', aiRateLimiter, handleStreamingChat);

  return app;
}

export async function startServer() {
  const app = createHushApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hush server running on http://localhost:${PORT}`);
  });
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === __filename;

if (isMainEntry && process.env.HUSH_TEST_NO_LISTEN !== '1') {
  startServer();
}
