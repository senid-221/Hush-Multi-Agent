import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoleSystemContext,
  classifyPromptMode,
  createBookingRecord,
  createMarketMatchRecord,
  generateLcOsGovernancePack,
  generateProjectBlueprint,
  inferActionLabelForTool,
  lookupGovService,
  lookupItCatalog,
} from './hushServices';

test('lookupGovService returns matching agency guides for Irembo, EjoHeza, RSSB, MINIJUST, RAB, MINAGRI', () => {
  const agencies = ['Irembo', 'EjoHeza', 'RSSB', 'MINIJUST', 'RAB', 'MINAGRI'] as const;
  for (const agency of agencies) {
    const res = lookupGovService(agency);
    assert.ok(res.length >= 1, `Expected guide for ${agency}`);
    assert.equal(res[0].agency, agency);
  }
});

test('lookupItCatalog filters by keyword and RWF budget', () => {
  const under600k = lookupItCatalog('laptop', 600000);
  assert.ok(under600k.length >= 1);
  assert.ok(under600k.every((item) => item.priceRwf <= 600000));

  const printers = lookupItCatalog('printer');
  assert.ok(printers.some((item) => item.category === 'printer'));
});

test('createBookingRecord and createMarketMatchRecord return structured task cards', () => {
  const booking = createBookingRecord({
    serviceType: 'Wi-Fi Router Setup',
    customerName: 'Aline',
    preferredDate: 'Tomorrow 10:00',
    location: 'Kigali',
  });
  assert.match(booking.referenceCode, /^HSH-BK-/);
  assert.equal(booking.category, 'IT Booking Maker');
  assert.ok(booking.steps.some((s) => s.includes('Aline')));

  const match = createMarketMatchRecord({
    role: 'buyer',
    itemSummary: '3 ThinkPad T14 laptops',
    budgetOrPrice: '680,000 RWF each',
  });
  assert.match(match.referenceCode, /^HSH-MK-/);
  assert.equal(match.category, 'Seller & Buyer Connector');
});

test('generateProjectBlueprint creates Hospital Management System ERM & multi-stack blueprints', () => {
  const hms = generateProjectBlueprint({
    projectType: 'hospital_erm',
    projectName: 'Kigali Care HMS',
    primaryStack: 'Angular + Node.js + PostgreSQL',
  });
  assert.match(hms.taskCard.referenceCode, /^HSH-DEV-/);
  assert.equal(hms.taskCard.category, 'Hospital ERM Blueprint');
  assert.ok(hms.architecture.databaseEntities.includes('patients'));
  assert.ok(hms.architecture.securityControls.some((s) => s.includes('RBAC')));

  const cpp = generateProjectBlueprint({
    projectType: 'systems_cpp_python',
  });
  assert.equal(cpp.taskCard.category, 'Python & C++ Module Blueprint');
});

test('generateLcOsGovernancePack creates structured LC-OS artifacts and repair steps', () => {
  const pack = generateLcOsGovernancePack({
    adoptionLevel: 'level_2',
    projectName: 'Kigali Hospital ERM',
    focusDomain: 'Healthcare software',
  });
  assert.match(pack.taskCard.referenceCode, /^HSH-LCOS-/);
  assert.equal(pack.taskCard.category, 'LC-OS Project Governance');
  assert.ok(pack.governance.artifactsRequired.includes('Canonical Numbers (budgets, rates, dates, targets)'));
  assert.ok(pack.governance.repairProtocol[0].startsWith('Stop:'));
});

test('inferActionLabelForTool returns specific action labels instead of generic text', () => {
  assert.match(inferActionLabelForTool('lookup_gov_service_guide'), /Irembo/i);
  assert.match(inferActionLabelForTool('lookup_it_catalog'), /equipment/i);
  assert.match(inferActionLabelForTool('create_it_booking'), /booking/i);
  assert.match(inferActionLabelForTool('match_buyer_seller'), /buyers & sellers/i);
  assert.match(inferActionLabelForTool('generate_project_blueprint'), /architecture|coding/i);
  assert.match(inferActionLabelForTool('generate_lc_os_workspace'), /LC-OS/i);
});

test('buildRoleSystemContext embeds role and task-tracker instructions', () => {
  const ctx = buildRoleSystemContext('gov-services', 'task-tracker');
  assert.match(ctx, /Irembo/);
  assert.match(ctx, /task progress/i);

  const codingCtx = buildRoleSystemContext('coding-agent', 'direct');
  assert.match(codingCtx, /Angular/i);
  assert.match(codingCtx, /C\+\+/i);

  const ermCtx = buildRoleSystemContext('erm-systems', 'direct');
  assert.match(ermCtx, /Hospital Management System/i);

  const lcosCtx = buildRoleSystemContext('lc-os', 'direct');
  assert.match(lcosCtx, /LC-OS/i);
  assert.match(lcosCtx, /Canonical Numbers/i);
});

test('classifyPromptMode distinguishes casual conversation from tasks in RW, EN, and FR', () => {
  assert.equal(classifyPromptMode({ text: 'Hii' }), 'conversation');
  assert.equal(classifyPromptMode({ text: 'Umeze ,ese ukora iki?' }), 'conversation');
  assert.equal(classifyPromptMode({ text: 'Muraho amakuru?' }), 'conversation');
  assert.equal(classifyPromptMode({ text: 'Bonjour, comment ça va ?' }), 'conversation');
  assert.equal(classifyPromptMode({ text: 'Thank you very much!' }), 'conversation');
  assert.equal(
    classifyPromptMode({ text: 'Muraho', serviceRole: 'lc-os', deliveryMode: 'direct' }),
    'conversation'
  );

  assert.equal(
    classifyPromptMode({ text: 'Show me step-by-step how to apply on Irembo' }),
    'task'
  );
  assert.equal(
    classifyPromptMode({ text: 'Mfasha kwandika CV nziza mu Kinyarwanda' }),
    'task'
  );
  assert.equal(
    classifyPromptMode({
      text: 'Create an LC-OS Running Document and Canonical Numbers ledger',
      serviceRole: 'lc-os',
    }),
    'task'
  );
  assert.equal(
    classifyPromptMode({ text: 'Hello', hasAttachments: true }),
    'task'
  );
  assert.equal(
    classifyPromptMode({ text: 'Ok', deliveryMode: 'task-tracker' }),
    'task'
  );
});
