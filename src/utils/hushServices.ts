export type HushServiceRole =
  | 'auto'
  | 'ict-teacher'
  | 'tech-solver'
  | 'gov-services'
  | 'rra-mifotra'
  | 'docs-email'
  | 'cyber-business'
  | 'modern-tech'
  | 'coding-agent'
  | 'erm-systems'
  | 'lc-os'
  | 'it-market'
  | 'it-booking';

export type ResponseDeliveryMode = 'direct' | 'task-tracker' | 'clarify';
export type PromptInteractionMode = 'conversation' | 'task';

export interface ServiceRoleMeta {
  id: HushServiceRole;
  label: string;
  shortDesc: string;
  quickPrompts: Array<{ label: string; prompt: string }>;
}

export interface EquipmentItem {
  id: string;
  name: string;
  category: 'laptop' | 'networking' | 'printer' | 'desktop' | 'accessory';
  specs: string;
  priceRwf: number;
  priceUsd: number;
  availability: string;
  sellerRegion: string;
}

export interface GovServiceGuide {
  agency: 'Irembo' | 'EjoHeza' | 'RSSB' | 'MINIJUST' | 'RAB' | 'MINAGRI';
  fullName: string;
  portalUrl: string;
  popularServices: string[];
  requirements: string[];
  typicalSteps: string[];
}

export interface TaskSummaryCard {
  title: string;
  category: string;
  referenceCode: string;
  status: string;
  steps: string[];
}

export const SERVICE_ROLES: ServiceRoleMeta[] = [
  {
    id: 'auto',
    label: 'All-in-One Hush',
    shortDesc: 'Smart routing across ICT, gov services, IT market & bookings',
    quickPrompts: [
      {
        label: 'Irembo service steps',
        prompt: 'Show me step-by-step how to apply for a birth certificate or criminal record on Irembo.',
      },
      {
        label: 'Learn Excel formulas',
        prompt: 'Teach me VLOOKUP and IF formulas in Excel like a beginner ICT student.',
      },
      {
        label: 'Find a laptop (RWF)',
        prompt: 'Recommend reliable laptops for coding and office work under 750,000 RWF.',
      },
      {
        label: 'Book IT support',
        prompt: 'Book an IT technician for Wi-Fi network troubleshooting and laptop setup.',
      },
    ],
  },
  {
    id: 'ict-teacher',
    label: 'ICT & Skills',
    shortDesc: 'ICT teacher & practical computer skills coaching',
    quickPrompts: [
      {
        label: 'Computer basics lesson',
        prompt: 'Teach me computer hardware, software, and file management step by step.',
      },
      {
        label: 'Networking & IP lesson',
        prompt: 'Explain IP addresses, DNS, and subnetting simply with examples.',
      },
      {
        label: 'MS Word & Excel',
        prompt: 'Give me a practical 15-minute exercise to master Excel spreadsheets.',
      },
    ],
  },
  {
    id: 'tech-solver',
    label: 'Tech Solver',
    shortDesc: 'Troubleshoot hardware, OS, software & network faults',
    quickPrompts: [
      {
        label: 'Slow laptop diagnosis',
        prompt: 'My Windows laptop is very slow and overheating. Walk me through fixing it safely.',
      },
      {
        label: 'Wi-Fi drops often',
        prompt: 'Help me troubleshoot why my router disconnects devices every few minutes.',
      },
      {
        label: 'Printer offline fix',
        prompt: 'My office printer says offline on Windows 11. How do I restore printing?',
      },
    ],
  },
  {
    id: 'gov-services',
    label: 'Irembo & Gov',
    shortDesc: 'Irembo, EjoHeza, RSSB, MINIJUST/Imanza, RAB & MINAGRI guidance',
    quickPrompts: [
      {
        label: 'Irembo & MoMo pay',
        prompt: 'How do I apply for services on Irembo and pay using Mobile Money (*182*8#)?',
      },
      {
        label: 'EjoHeza & RSSB',
        prompt: 'Explain how to register and contribute to EjoHeza (*506#) and check RSSB pension status.',
      },
      {
        label: 'Imanza / Kashempuruza',
        prompt: 'Explain how Rwanda Judiciary IECMS works and what is verified for Kashempuruza services.',
      },
    ],
  },
  {
    id: 'rra-mifotra',
    label: 'RRA & MIFOTRA',
    shortDesc: 'RRA TIN/E-Tax/EBM guidance & MIFOTRA e-Recruitment prep',
    quickPrompts: [
      {
        label: 'RRA TIN & E-Tax steps',
        prompt: 'Walk me through RRA TIN checks, e-Tax declaration steps, and saving official receipts.',
      },
      {
        label: 'MIFOTRA job checklist',
        prompt: 'What documents and PDF format rules are needed for MIFOTRA e-Recruitment applications?',
      },
    ],
  },
  {
    id: 'docs-email',
    label: 'Docs & Email',
    shortDesc: 'CVs, official letters, PDF tools, OCR & secure Gmail guidance',
    quickPrompts: [
      {
        label: 'Create clean CV PDF',
        prompt: 'Help me structure a clean professional CV for a MIFOTRA or corporate job in Rwanda.',
      },
      {
        label: 'Safe Gmail setup',
        prompt: 'Give me the step-by-step privacy checklist to help a customer create a Gmail account safely.',
      },
    ],
  },
  {
    id: 'cyber-business',
    label: 'Cyber Café Ops',
    shortDesc: 'Customer service, pricing, privacy hygiene & print workflows',
    quickPrompts: [
      {
        label: 'Customer privacy SOP',
        prompt: 'What are the mandatory data protection and privacy rules when printing customer National IDs?',
      },
      {
        label: 'Daily print & scan workflow',
        prompt: 'Recommend a fast daily checklist for managing printing, scanning, and transparent Cyber Café pricing.',
      },
    ],
  },
  {
    id: 'modern-tech',
    label: 'Modern Tech & AI',
    shortDesc: 'AI literacy, cloud collaboration, cybersecurity & coding basics',
    quickPrompts: [
      {
        label: 'AI & phishing safety',
        prompt: 'Teach me how to spot MoMo and email phishing scams and verify AI-generated advice.',
      },
      {
        label: 'Cloud & coding intro',
        prompt: 'Explain how cloud storage, APIs, and web apps work using simple everyday examples.',
      },
    ],
  },
  {
    id: 'coding-agent',
    label: 'Coding Agent',
    shortDesc: 'Full-stack coding in HTML, JS/TS, Angular, Node.js, Python & C++',
    quickPrompts: [
      {
        label: 'Modern HTML/CSS/JS site',
        prompt: 'Build a modern responsive landing page in HTML, CSS, and JavaScript with accessible navigation and form validation.',
      },
      {
        label: 'Angular + Node.js API',
        prompt: 'Write an Angular standalone component and a matching Node.js Express TypeScript REST endpoint with validation.',
      },
      {
        label: 'Python & C++ module',
        prompt: 'Write a clean Python FastAPI service and a high-performance C++17 data processor with unit test examples.',
      },
      {
        label: 'Debug & refactor code',
        prompt: 'Help me architect, debug, and test a full-stack web application using the coding-agent workflow.',
      },
    ],
  },
  {
    id: 'erm-systems',
    label: 'ERM & Hospital',
    shortDesc: 'Design & build Enterprise ERMs including Hospital Management Systems',
    quickPrompts: [
      {
        label: 'Hospital ERM blueprint',
        prompt: 'Design and scaffold a complete Hospital Management System ERM with patient EMR, OPD/IPD, pharmacy, lab, billing, and RBAC.',
      },
      {
        label: 'Patient & pharmacy DB',
        prompt: 'Write the SQL/database schema and Node.js + Angular API structure for a Hospital Management System.',
      },
      {
        label: 'Mutuelle & billing RBAC',
        prompt: 'Design role-based access control (Doctor, Nurse, Pharmacist, Cashier) and Mutuelle billing audit logs for a clinic ERM.',
      },
      {
        label: 'Clinic inventory & queue',
        prompt: 'Build a pharmacy stock expiry tracker and patient triage queue module in Python or TypeScript.',
      },
    ],
  },
  {
    id: 'lc-os',
    label: 'LC-OS Ops',
    shortDesc: 'LC-OS governance: Running Docs, Canonical Numbers, Failure Logs & Repair',
    quickPrompts: [
      {
        label: 'Choose LC-OS Level (0–4)',
        prompt: 'Assess my project and recommend the lightest LC-OS Adoption Level (0 to 4) with the exact templates needed.',
      },
      {
        label: 'Running Doc & Numbers',
        prompt: 'Create an LC-OS Running Document and Canonical Numbers ledger for my software or ERM project to eliminate drift.',
      },
      {
        label: 'Run Repair Protocol',
        prompt: 'Diagnose a recurring AI or code workflow breakdown using the LC-OS Failure Taxonomy and Repair Protocol (Stop -> Diagnose -> Rollback -> Note).',
      },
      {
        label: 'Audit & TraceSpec',
        prompt: 'Set up an LC-OS Challenge Protocol and Level 4 TraceSpec audit checklist for high-stakes decisions.',
      },
    ],
  },
  {
    id: 'it-market',
    label: 'IT Market',
    shortDesc: 'IT equipment advisor & seller–buyer connector',
    quickPrompts: [
      {
        label: 'Office laptops catalog',
        prompt: 'Show available business laptops and compare prices and specs for an office team.',
      },
      {
        label: 'Connect seller & buyer',
        prompt: 'I want to buy 5 refurbished ThinkPad laptops in Kigali. Connect me with verified sellers.',
      },
      {
        label: 'Router & printer quote',
        prompt: 'Help me compare dual-band routers and multifunction printers for a small business.',
      },
    ],
  },
  {
    id: 'it-booking',
    label: 'IT Booking',
    shortDesc: 'Schedule IT repairs, training sessions & tech consultations',
    quickPrompts: [
      {
        label: 'Book hardware repair',
        prompt: 'I need to book a laptop screen and SSD upgrade appointment in Kigali.',
      },
      {
        label: 'Book ICT training',
        prompt: 'Schedule a 2-week computer skills training session for 6 staff members.',
      },
      {
        label: 'Book gov portal help',
        prompt: 'Book an assisted session for Irembo, EjoHeza, and RSSB account setup.',
      },
    ],
  },
];

export const IT_EQUIPMENT_CATALOG: EquipmentItem[] = [
  {
    id: 'eq-thinkpad-t14',
    name: 'Lenovo ThinkPad T14 Gen 3 (Refurbished Grade A)',
    category: 'laptop',
    specs: 'Intel Core i5-1235U, 16GB RAM, 512GB NVMe SSD, 14" FHD IPS',
    priceRwf: 680000,
    priceUsd: 495,
    availability: 'In stock (Kigali Hub)',
    sellerRegion: 'Kigali - Nyarugenge',
  },
  {
    id: 'eq-hp-elitebook-840',
    name: 'HP EliteBook 840 G9',
    category: 'laptop',
    specs: 'Intel Core i7-1255U, 16GB RAM, 512GB SSD, Backlit Keyboard',
    priceRwf: 890000,
    priceUsd: 645,
    availability: 'In stock (3 units)',
    sellerRegion: 'Kigali - Gasabo',
  },
  {
    id: 'eq-dell-latitude-5420',
    name: 'Dell Latitude 5420 Business Edition',
    category: 'laptop',
    specs: 'Intel Core i5-1145G7, 16GB RAM, 256GB SSD, Windows 11 Pro',
    priceRwf: 540000,
    priceUsd: 390,
    availability: 'In stock (6 units)',
    sellerRegion: 'Kigali - Kicukiro',
  },
  {
    id: 'eq-mikrotik-hap',
    name: 'MikroTik hAP ax2 Dual-Band Wi-Fi 6 Router',
    category: 'networking',
    specs: 'Quad-core ARM, 5x Gigabit Ethernet, Dual-band 2.4/5GHz Wi-Fi 6',
    priceRwf: 155000,
    priceUsd: 112,
    availability: 'In stock',
    sellerRegion: 'Kigali - Chic Building',
  },
  {
    id: 'eq-epson-l3250',
    name: 'Epson EcoTank L3250 Wireless Multifunction Printer',
    category: 'printer',
    specs: 'Print/Scan/Copy, Wi-Fi Direct, High-yield EcoTank ink bottles',
    priceRwf: 310000,
    priceUsd: 225,
    availability: 'In stock',
    sellerRegion: 'Kigali - Nyarugenge',
  },
  {
    id: 'eq-optiplex-7090',
    name: 'Dell OptiPlex 7090 Small Form Factor Desktop',
    category: 'desktop',
    specs: 'Intel Core i5-11500, 16GB RAM, 512GB SSD, 24" Dell Monitor Bundle',
    priceRwf: 790000,
    priceUsd: 575,
    availability: 'Available on order (2 days)',
    sellerRegion: 'Kigali - Gasabo',
  },
];

export const GOV_SERVICES_DIRECTORY: GovServiceGuide[] = [
  {
    agency: 'Irembo',
    fullName: 'IremboGov Citizen Services Portal',
    portalUrl: 'https://irembo.gov.rw',
    popularServices: [
      'Birth, Marriage & Civil Status Certificates',
      'Criminal Record Certificate (Police Clearance)',
      'National ID Replacement & Provisional Driving License Registration',
      'Passport Application & Land Title Transfers',
    ],
    requirements: [
      'Rwandan National ID number or Passport/Foreigner ID',
      'Active phone number (MTN / Airtel) or email for notifications',
      'Mobile Money (MoMo), Airtel Money, or bank card for application fee',
    ],
    typicalSteps: [
      'Visit irembo.gov.rw and choose the needed service category.',
      'Enter National ID and verify applicant details.',
      'Upload required supporting documents in PDF/JPG.',
      'Submit and pay using the generated billing code (*182*8# or card).',
      'Track application status with the reference number.',
    ],
  },
  {
    agency: 'EjoHeza',
    fullName: 'EjoHeza Long-Term Savings Scheme (LTSS)',
    portalUrl: 'https://ejoheza.gov.rw',
    popularServices: [
      'Individual & Family Long-Term Pension Savings Registration',
      'USSD *506# Self-Registration & Mobile Money Contributions',
      'Checking Savings Balance & Government Co-Contribution Eligibility',
    ],
    requirements: [
      'National ID number (16 digits)',
      'Registered mobile phone number',
    ],
    typicalSteps: [
      'Dial *506# or visit ejoheza.gov.rw.',
      'Select Registration and enter your National ID.',
      'Confirm your name and choose your savings frequency.',
      'Contribute via MTN MoMo or Airtel Money anytime.',
    ],
  },
  {
    agency: 'RSSB',
    fullName: 'Rwanda Social Security Board',
    portalUrl: 'https://www.rssb.rw',
    popularServices: [
      'Pension & Occupational Hazards Contributions Verification (Imisanzu)',
      'Community-Based Health Insurance (Mutuelle de Santé) & RAMA Medical Insurance',
      'Maternity Leave Benefits Claims',
    ],
    requirements: [
      'National ID / RSSB Social Security Number',
      'Employer TIN (for corporate declarations) or Irembo/USSD *909# for Mutuelle',
    ],
    typicalSteps: [
      'Log into the RSSB member portal (imisanzu.rssb.rw) or dial *909# for Mutuelle.',
      'Verify employer monthly declarations or household Mutuelle category.',
      'Complete contribution or download contribution statement.',
    ],
  },
  {
    agency: 'MINIJUST',
    fullName: 'Ministry of Justice',
    portalUrl: 'https://www.minijust.gov.rw',
    popularServices: [
      'IECMS (Integrated Electronic Case Management System) Court Filings',
      'Notary & Legal Aid Guidance (MAJ - Maison d’Accès à la Justice)',
      'Abunzi Mediation & Execution of Court Judgments Guidance',
    ],
    requirements: [
      'National ID and case reference or supporting legal documents',
      'IECMS user account for online court submissions',
    ],
    typicalSteps: [
      'Identify whether the matter goes through Abunzi, MAJ legal aid, or IECMS.',
      'Gather ID, contracts, or summons documents.',
      'Submit digitally via IECMS or visit the district MAJ office.',
    ],
  },
  {
    agency: 'RAB',
    fullName: 'Rwanda Agriculture and Animal Resources Development Board',
    portalUrl: 'https://www.rab.gov.rw',
    popularServices: [
      'Smart Nkunganire System (SNS) Subsidized Seeds & Fertilizers',
      'Veterinary Extension, Girinka & Livestock Vaccination Programs',
      'Crop Disease Alerts, Soil Testing & Irrigation Support',
    ],
    requirements: [
      'National ID and Ubudehe / Farmer registration in Smart Nkunganire (*774#)',
      'Land parcel UPI number for agricultural input allocation',
    ],
    typicalSteps: [
      'Register your farm plot in Smart Nkunganire via *774# or sector agronomist.',
      'Select crop season inputs (seeds/fertilizer) and agro-dealer.',
      'Pay farmer contribution and collect inputs using SMS voucher.',
    ],
  },
  {
    agency: 'MINAGRI',
    fullName: 'Ministry of Agriculture and Animal Resources',
    portalUrl: 'https://www.minagri.gov.rw',
    popularServices: [
      'Agricultural Export & Phytosanitary Certification (via NAEB/RALIS)',
      'Agri-Business Permits, Cooperative Support & Weather/Market Advisories',
      'National Strategic Grain Reserve & Food Security Programs',
    ],
    requirements: [
      'Business/Cooperative registration certificate (RDB) for permits',
      'District/Sector agricultural endorsement where applicable',
    ],
    typicalSteps: [
      'Review permit or program guidelines on minagri.gov.rw.',
      'Prepare farm or cooperative registration documents.',
      'Submit through the relevant agricultural digital portal or district office.',
    ],
  },
];

export function lookupItCatalog(query: string, maxBudgetRwf?: number): EquipmentItem[] {
  const q = query.trim().toLowerCase();
  const filtered = IT_EQUIPMENT_CATALOG.filter((item) => {
    const budgetOk =
      typeof maxBudgetRwf === 'number' && maxBudgetRwf > 0
        ? item.priceRwf <= maxBudgetRwf
        : true;
    if (!budgetOk) return false;
    if (!q || q === 'all') return true;
    const haystack = `${item.name} ${item.category} ${item.specs} ${item.sellerRegion}`.toLowerCase();
    return q.split(/\s+/).some((word) => word.length > 2 && haystack.includes(word));
  });
  return filtered.length > 0 ? filtered : IT_EQUIPMENT_CATALOG.slice(0, 4);
}

export function lookupGovService(agencyQuery: string): GovServiceGuide[] {
  const q = agencyQuery.trim().toLowerCase();
  if (!q) return GOV_SERVICES_DIRECTORY;
  const matched = GOV_SERVICES_DIRECTORY.filter(
    (g) =>
      g.agency.toLowerCase().includes(q) ||
      g.fullName.toLowerCase().includes(q) ||
      g.popularServices.some((s) => s.toLowerCase().includes(q))
  );
  return matched.length > 0 ? matched : GOV_SERVICES_DIRECTORY;
}

export function createBookingRecord(params: {
  serviceType: string;
  customerName?: string;
  preferredDate?: string;
  location?: string;
  notes?: string;
}): TaskSummaryCard {
  const refCode = `HSH-BK-${Math.floor(1000 + Math.random() * 9000)}`;
  const who = params.customerName?.trim() || 'Client';
  const when = params.preferredDate?.trim() || 'Next available slot';
  const where = params.location?.trim() || 'Kigali / Remote support';
  return {
    title: `IT Booking: ${params.serviceType || 'Technical Consultation'}`,
    category: 'IT Booking Maker',
    referenceCode: refCode,
    status: 'Scheduled & Ready',
    steps: [
      `Client: ${who}`,
      `Schedule: ${when} (${where})`,
      params.notes ? `Scope: ${params.notes}` : 'Technician & checklist assigned',
      'Reply in chat to confirm contact phone or modify time.',
    ],
  };
}

export function createMarketMatchRecord(params: {
  role: 'buyer' | 'seller';
  itemSummary: string;
  budgetOrPrice?: string;
  location?: string;
}): TaskSummaryCard {
  const refCode = `HSH-MK-${Math.floor(1000 + Math.random() * 9000)}`;
  const sideLabel = params.role === 'seller' ? 'Seller Listing' : 'Buyer Request';
  return {
    title: `${sideLabel}: ${params.itemSummary}`,
    category: 'Seller & Buyer Connector',
    referenceCode: refCode,
    status: 'Matching Verified Partners',
    steps: [
      `Role: ${params.role === 'seller' ? 'Verified Equipment Seller' : 'Equipment Buyer'}`,
      `Target: ${params.budgetOrPrice || 'Negotiable market rate'}`,
      `Location: ${params.location || 'Kigali & Nationwide'}`,
      'Safety tip: Inspect hardware serials & test battery/ports before payment.',
    ],
  };
}

export function generateProjectBlueprint(params: {
  projectType: 'hospital_erm' | 'enterprise_erm' | 'modern_website' | 'fullstack_app' | 'systems_cpp_python';
  projectName?: string;
  primaryStack?: string;
  targetModules?: string[];
}): {
  taskCard: TaskSummaryCard;
  architecture: {
    projectName: string;
    projectType: string;
    stack: string[];
    coreModules: string[];
    databaseEntities: string[];
    securityControls: string[];
    verificationChecklist: string[];
  };
} {
  const refCode = `HSH-DEV-${Math.floor(1000 + Math.random() * 9000)}`;
  const name = params.projectName?.trim() || (
    params.projectType === 'hospital_erm'
      ? 'Hospital Management System (HMS ERM)'
      : params.projectType === 'enterprise_erm'
      ? 'Enterprise Resource Management (ERM)'
      : params.projectType === 'modern_website'
      ? 'Modern Responsive Website'
      : params.projectType === 'systems_cpp_python'
      ? 'Python & C++ Service Module'
      : 'Full-Stack Web Application'
  );

  const presets: Record<
    typeof params.projectType,
    {
      category: string;
      stack: string[];
      modules: string[];
      entities: string[];
      security: string[];
      tests: string[];
    }
  > = {
    hospital_erm: {
      category: 'Hospital ERM Blueprint',
      stack: [
        params.primaryStack?.trim() || 'Angular + Node.js/Express (TypeScript) + PostgreSQL',
        'Python FastAPI analytics/triage worker (optional)',
        'Role-Based Access Control (RBAC) & Immutable Audit Logs',
      ],
      modules: [
        'Patient Registration & National ID / MRN Lookup',
        'OPD / IPD Clinical Encounters & Doctor Triage Queue',
        'Pharmacy Dispensing & Batch/Expiry Stock Control',
        'Laboratory & Radiology Order/Result Workflow',
        'Billing, Mutuelle de Santé / RSSB RAMA Insurance & Receipts',
      ],
      entities: [
        'patients',
        'encounters',
        'appointments',
        'prescriptions',
        'pharmacy_batches',
        'lab_orders',
        'invoices_payments',
        'audit_logs',
      ],
      security: [
        'Strict RBAC per role (Doctor, Nurse, Pharmacist, Lab Tech, Cashier, Admin)',
        'Parameterized SQL queries & encrypted PHI at rest/TLS in transit',
        'Append-only audit trail for every medical record view/edit',
      ],
      tests: [
        'Verify RBAC denies unauthorized cross-role writes (e.g., Cashier cannot edit clinical notes)',
        'Verify pharmacy dispensing decrements batch stock atomically & blocks expired lots',
        'Verify billing totals & Mutuelle co-pay calculation unit tests',
      ],
    },
    enterprise_erm: {
      category: 'Enterprise ERM Blueprint',
      stack: [
        params.primaryStack?.trim() || 'Angular / React + Node.js (TypeScript) or Python + PostgreSQL',
        'REST API + JWT/Session Auth + RBAC',
      ],
      modules: [
        'Organization, Staff & Role Permissions Directory',
        'Inventory, Procurement & Supplier Ledger',
        'Sales / POS Invoicing & Tax/Receipt Audit',
        'HR Attendance, Payroll & Approval Workflows',
      ],
      entities: [
        'users_roles',
        'departments',
        'inventory_items',
        'purchase_orders',
        'invoices',
        'audit_logs',
      ],
      security: [
        'Server-side permission checks on all mutating routes',
        'Schema validation (Zod/Pydantic) on every request payload',
      ],
      tests: [
        'Unit-test inventory ledger balance & approval state transitions',
        'Integration-test role authorization & validation error handling',
      ],
    },
    modern_website: {
      category: 'Modern Web Blueprint',
      stack: [
        params.primaryStack?.trim() || 'Semantic HTML5 + Modern CSS/Tailwind + JavaScript/TypeScript or Angular',
      ],
      modules: [
        'Responsive Hero, Accessible Navigation & Mobile Drawer',
        'Interactive Feature Sections & Service Catalog',
        'Validated Contact / Booking Form & SEO Metadata',
      ],
      entities: ['site_config', 'services', 'contact_inquiries'],
      security: [
        'CSP & safe text rendering (zero raw innerHTML injection)',
        'Client + server input sanitization on forms',
      ],
      tests: [
        'Check desktop (1440px) and mobile (390px) responsive layout with zero horizontal scroll',
        'Verify keyboard navigation, semantic landmarks, and form validation states',
      ],
    },
    fullstack_app: {
      category: 'Full-Stack App Blueprint',
      stack: [
        params.primaryStack?.trim() || 'Angular / React + Node.js Express TypeScript + SQL/Firestore',
      ],
      modules: [
        'Modular UI Components & Typed API Client',
        'Validated REST API Routes & Auth Middleware',
        'Automated Unit & Endpoint Test Suite',
      ],
      entities: ['users', 'sessions', 'domain_records', 'audit_logs'],
      security: [
        'Environment-based secret management (no hardcoded credentials)',
        'Rate limiting, CORS/security headers, and server-side RBAC',
      ],
      tests: [
        'Run TypeScript typecheck, unit tests, and API endpoint contract tests',
      ],
    },
    systems_cpp_python: {
      category: 'Python & C++ Module Blueprint',
      stack: [
        params.primaryStack?.trim() || 'Modern C++17/20 (CMake) + Python 3.12 (FastAPI/pytest)',
      ],
      modules: [
        'Memory-safe C++ core engine (RAII, std::unique_ptr, std::span/vector)',
        'Python API / CLI wrapper with strict Pydantic validation',
        'Deterministic benchmark & unit test harness',
      ],
      entities: ['input_schema', 'processing_pipeline', 'result_payload'],
      security: [
        'Bounds checking on buffers, sanitizers (-fsanitize=address,undefined) in C++ builds',
        'No shell injection or unsafe pickle/eval deserialization in Python',
      ],
      tests: [
        'Run CTest / GoogleTest with AddressSanitizer + pytest edge-case suite',
      ],
    },
  };

  const preset = presets[params.projectType];
  const modules =
    params.targetModules && params.targetModules.length > 0
      ? params.targetModules.slice(0, 6)
      : preset.modules;

  const taskCard: TaskSummaryCard = {
    title: name,
    category: preset.category,
    referenceCode: refCode,
    status: 'Architecture & Code Ready',
    steps: [
      `Stack: ${preset.stack[0]}`,
      `Core Modules (${modules.length}): ${modules.slice(0, 3).join(' · ')}`,
      `Entities: ${preset.entities.slice(0, 5).join(', ')}`,
      `Verify: ${preset.tests[0]}`,
    ],
  };

  return {
    taskCard,
    architecture: {
      projectName: name,
      projectType: params.projectType,
      stack: preset.stack,
      coreModules: modules,
      databaseEntities: preset.entities,
      securityControls: preset.security,
      verificationChecklist: preset.tests,
    },
  };
}

export function generateLcOsGovernancePack(params: {
  adoptionLevel: 'level_0' | 'level_1' | 'level_2' | 'level_3' | 'level_4';
  projectName?: string;
  focusDomain?: string;
}): {
  taskCard: TaskSummaryCard;
  governance: {
    projectName: string;
    adoptionLevel: string;
    levelLabel: string;
    artifactsRequired: string[];
    repairProtocol: string[];
    failureTaxonomyChecks: string[];
    sourceFramework: string;
  };
} {
  const refCode = `HSH-LCOS-${Math.floor(1000 + Math.random() * 9000)}`;
  const name = params.projectName?.trim() || 'HUSH Governed Project';
  const domain = params.focusDomain?.trim() || 'Multi-session software & operations';

  const levelMap: Record<
    typeof params.adoptionLevel,
    { label: string; artifacts: string[]; reviewCadence: string }
  > = {
    level_0: {
      label: 'Level 0 — Native AI Workspace Only',
      artifacts: ['Single active chat/project workspace', 'Uploaded reference files (optional)'],
      reviewCadence: 'Ad-hoc only',
    },
    level_1: {
      label: 'Level 1 — Light LC-OS',
      artifacts: ['Running Document (objective, decisions, constraints)', 'Optional Canonical Numbers'],
      reviewCadence: 'Start of each session',
    },
    level_2: {
      label: 'Level 2 — Governed LC-OS',
      artifacts: [
        'Running Document',
        'Canonical Numbers (budgets, rates, dates, targets)',
        'Failure Log',
        'Repair Protocol (Stop -> Diagnose -> Rollback -> Note)',
        'Stability Ping',
      ],
      reviewCadence: 'Milestone & weekly check',
    },
    level_3: {
      label: 'Level 3 — Full LC-OS',
      artifacts: [
        'Strategy Master',
        'Running Document',
        'Canonical Numbers',
        'Failure Log & Repair Protocol',
        'Challenge Protocol & Stability Ping',
        'Affective Governance boundaries',
      ],
      reviewCadence: 'Weekly Review Checklist',
    },
    level_4: {
      label: 'Level 4 — Research / Audit Mode',
      artifacts: [
        'Full Level 3 Governance Stack',
        'TraceSpec Execution & Citation Schema',
        'Explicit Versioning & Preserved Audit History',
      ],
      reviewCadence: 'Every decision & release gate',
    },
  };

  const chosen = levelMap[params.adoptionLevel];
  const repairProtocol = [
    'Stop: halt compounding edits when drift or mismatch is detected.',
    'Diagnose: classify under LC-OS Failure Taxonomy (Context Drift, Version Divergence, Numerical Error, Boundary Violation, Citation Drift, Tool Drift).',
    'Rollback: restore last verified canonical file or decision state.',
    'Note: log root cause & prevention rule in Failure Log + Running Document.',
  ];
  const failureChecks = [
    'Context & Memory Drift: re-read Running Document before starting work.',
    'File & Version Divergence: maintain one canonical artifact per domain.',
    'Numerical Reasoning Errors: source all budgets/rates from Canonical Numbers.',
    'Governance & Boundary Violations: verify domain scope & user approvals.',
  ];

  const taskCard: TaskSummaryCard = {
    title: `LC-OS: ${name}`,
    category: 'LC-OS Project Governance',
    referenceCode: refCode,
    status: chosen.label,
    steps: [
      `Scope: ${domain}`,
      `Artifacts (${chosen.artifacts.length}): ${chosen.artifacts.slice(0, 3).join(' · ')}`,
      'Repair Loop: Stop -> Diagnose -> Rollback -> Note',
      `Review Cadence: ${chosen.reviewCadence}`,
    ],
  };

  return {
    taskCard,
    governance: {
      projectName: name,
      adoptionLevel: params.adoptionLevel,
      levelLabel: chosen.label,
      artifactsRequired: chosen.artifacts,
      repairProtocol,
      failureTaxonomyChecks: failureChecks,
      sourceFramework: 'LivingFramework/LC-OS-Project (CC BY 4.0)',
    },
  };
}

export function inferActionLabelForTool(toolName: string): string {
  switch (toolName) {
    case 'lookup_gov_service_guide':
      return 'Checking Irembo, EjoHeza & RSSB service records...';
    case 'lookup_it_catalog':
      return 'Collecting IT equipment specs & pricing...';
    case 'create_it_booking':
      return 'Creating IT booking & assigning task slot...';
    case 'match_buyer_seller':
      return 'Connecting verified IT buyers & sellers...';
    case 'generate_project_blueprint':
      return 'Generating coding & system architecture blueprint...';
    case 'generate_lc_os_workspace':
      return 'Preparing LC-OS Running Doc, Canonical Numbers & Repair Protocol...';
    default:
      return 'Executing backend service tool...';
  }
}

export function buildRoleSystemContext(
  serviceRole: HushServiceRole,
  deliveryMode: ResponseDeliveryMode
): string {
  const roleDirectives: Record<HushServiceRole, string> = {
    auto: 'You are Hush, an all-in-one specialist acting as: (1) ICT Teacher & Computer Skills Trainer, (2) Technical Problems Solver, (3) Full-Stack Coding Agent & Enterprise/Hospital ERM Architect (HTML, CSS, JS/TS, Angular, Node.js, Python, C++), (4) LC-OS Project Governance & Reliability Advisor, (5) IT Equipment Seller Advisor & Buyer-Seller Connector, (6) Rwandan Government Digital Services Guide (Irembo, MIFOTRA, RRA, Kashempuruza, Imanza/MINIJUST, EjoHeza, RSSB, RAB, MINAGRI), and (7) IT Booking Maker.',
    'ict-teacher':
      'Focus as an encouraging ICT Teacher and Computer Skills Provider. Teach step-by-step with clear real-world analogies, short practice exercises, and check-in tips.',
    'tech-solver':
      'Focus as a senior Technical Problems Solver. Diagnose hardware, software, OS, printer, and network faults systematically from quickest/safest checks to advanced fixes.',
    'gov-services':
      'Focus as an accurate Rwandan Governmental Services Navigator for Irembo, EjoHeza, RSSB, MINIJUST/IECMS, Kashempuruza, RAB, and MINAGRI. Provide official portal URLs, USSD codes where applicable, required documents, and clear step-by-step instructions.',
    'rra-mifotra':
      'Focus as a verified RRA Tax & MIFOTRA Employment guidance specialist. Guide users accurately on TIN, e-Tax, EBM v2, M-Declaration (*800#), and MIFOTRA e-Recruitment checklists without fabricating tax rates or deadlines.',
    'docs-email':
      'Focus as a Document & Email Expert for Rwandan Cyber Cafés. Help draft CVs, cover letters, official letters, print-ready PDF steps, and secure Gmail/2FA onboarding without requesting passwords or OTPs.',
    'cyber-business':
      'Focus as a Cyber Café Business & Operations Expert. Coach operators on customer service, pricing management, print/scan workflow efficiency, and strict customer privacy compliance.',
    'modern-tech':
      'Focus as a Modern Technology & AI Trainer. Teach AI literacy, cloud collaboration, cybersecurity hygiene, mobile payments safety, and introductory coding with accessible Rwandan examples.',
    'coding-agent':
      'Focus as HUSH Coding Agent (integrating the installed coding_agent skill workflow): build clean, modular, production-ready websites and software in HTML5/CSS3, JavaScript/TypeScript, Angular, Node.js/Express, Python, and modern C++17/20. Whenever building a website, landing page, web app, or dashboard UI, ALWAYS include a complete, self-contained interactive ```html preview block (with embedded <style> and interactive <script> — no external CDN script dependencies or broken external image URLs) so HUSH Live Preview renders the finished product immediately. Also provide concrete build/test commands.',
    'erm-systems':
      'Focus as an Enterprise & Hospital Management System (HMS/ERM) Architect. Design and generate production-grade ERM modules (Patient Registration/EMR, OPD/IPD, Doctor Scheduling, Pharmacy batch/expiry stock, Lab Orders, Mutuelle/Insurance Billing, RBAC, Audit Logs). Whenever the user asks to build or scaffold an ERM or management system, ALWAYS include a complete, self-contained interactive ```html live UI preview block (working tabs, patient/record table, search/filter, add-entry form with inline CSS and JS) alongside the requested database schemas or Node.js/Python/Angular backend code so HUSH renders a clickable finished system preview.',
    'lc-os':
      'Focus as HUSH LC-OS Governance Specialist (integrating LivingFramework/LC-OS-Project): recommend the lightest LC-OS Adoption Level (0–4), scaffold Running Documents, Canonical Numbers ledgers, Failure Logs, Challenge/TraceSpec checklists, and apply the Repair Protocol (Stop -> Diagnose -> Rollback -> Note) to stop context drift, version divergence, and numerical errors.',
    'it-market':
      'Focus as an IT Equipment Seller Advisor and Seller-Buyer Connector. Compare specs, quote realistic RWF/USD budgets using the catalog tool, and facilitate safe buyer-seller matching.',
    'it-booking':
      'Focus as an IT Booking Maker. Help schedule IT support, hardware repairs, ICT training, or digital service assistance using the booking tool and summarize confirmed slot details.',
  };

  const deliveryDirective =
    deliveryMode === 'task-tracker'
      ? 'Present your response as a clear, numbered task progress breakdown showing completed checks and actionable next steps.'
      : 'Respond clearly and concisely in well-organized short paragraphs or bullet points.';

  return `${roleDirectives[serviceRole]} ${deliveryDirective}`;
}

const CONVERSATIONAL_PHRASES = [
  /^(hi+|hey+|hello+|yo+|sup|hiya|greetings|good\s+(morning|afternoon|evening|night))(\s+hush)?$/i,
  /^(muraho|mwaramutse|mwiriwe|mwirirwe|bite|amakuru(\s+yawe)?|nimeza|ni\s+meza|yego|oya|sawa|byiza|ntakibazo|urakoze|murakoze(\s+cyane)?|komeza|tuganire)$/i,
  /^(bonjour|salut|bonsoir|coucou|ca\s+va|ça\s+va|merci(\s+beaucoup)?|oui|non|d'accord|au\s+revoir)$/i,
  /^(thanks?|thank\s+you|ok(?:ay)?|cool|great|awesome|nice|got\s+it|understood|bye|goodbye|see\s+you)$/i,
  /\b(umeze(\s+ute)?|amakuru\s+yawe|ese\s+ukora\s+iki|ukora\s+iki|uri\s+nde|witwa\s+nde|how\s+are\s+you|how\s+is\s+it\s+going|what'?s\s+up|whats\s+up|who\s+are\s+you|what\s+can\s+you\s+do|what\s+do\s+you\s+do|comment\s+(vas-tu|allez-vous|ça\s+va)|qui\s+es-tu|que\s+fais-tu)\b/i,
];

const TASK_SIGNAL_PATTERN =
  /\b(create|build|make|generate|write|draft|fix|solve|troubleshoot|debug|diagnose|check|search|find|lookup|calculate|compute|explain|teach|learn|guide|steps?|how\s+to|how\s+do\s+i|how\s+can\s+i|book|schedule|buy|sell|price|cost|quote|audit|translate|summarize|design|code|implement|install|configure|setup|set\s+up|convert|extract|preview|website|webpage|landing\s+page|dashboard|portal|pdf|cv|resume|letter|email|gmail|excel|word|powerpoint|spreadsheet|irembo|rra|tin|ebm|mifotra|ejoheza|rssb|minijust|iecms|rab|minagri|kashempuruza|mutuelle|laptop|printer|router|network|wifi|wi-fi|windows|linux|ubuntu|html|css|javascript|typescript|python|node|c\+\+|cpp|angular|react|erm|emr|hospital|pharmacy|patient|lc-os|lcos|tracespec|running\s+doc|canonical\s+numbers|failure\s+log|repair\s+protocol|rwf|usd|booking|appointment|api|database|sql|firebase|kora|andika|shakisha|fasha|mfasha|nyigisha|unyigisha|sobanura|sobanurira|tegurira|gura|gurisha|igiciro|ibiciro|nigute|ni\s+gute|igaragaze|kugaragaza|cr[eé]e[rz]?|écri[revs]|aide[rz]?|explique[rz]?|cherche[rz]?|r[eé]pare[rz]?|r[eé]server)\b/i;

export function classifyPromptMode(params: {
  text: string;
  serviceRole?: HushServiceRole;
  deliveryMode?: ResponseDeliveryMode;
  clarifyQuestions?: boolean;
  hasAttachments?: boolean;
}): PromptInteractionMode {
  if (
    params.hasAttachments ||
    params.clarifyQuestions ||
    params.deliveryMode === 'task-tracker' ||
    params.deliveryMode === 'clarify'
  ) {
    return 'task';
  }

  const raw = (params.text || '').trim();
  if (!raw) {
    return 'conversation';
  }

  const normalized = raw
    .replace(/[?!.,;:'"()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = normalized ? normalized.split(' ') : [];

  if (TASK_SIGNAL_PATTERN.test(raw) || /```|https?:\/\/|\d+\s*[\+\-\*\/=]\s*\d+/.test(raw)) {
    return 'task';
  }

  if (CONVERSATIONAL_PHRASES.some((re) => re.test(normalized))) {
    return 'conversation';
  }

  if (params.serviceRole && params.serviceRole !== 'auto') {
    return 'task';
  }

  if (words.length >= 12) {
    return 'task';
  }

  if (words.length <= 6) {
    return 'conversation';
  }

  return 'task';
}

