process.env.HUSH_TEST_NO_LISTEN = '1';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createHushApiApp } from '../server.ts';
import { createRateLimiter, resolveRoleForActor } from './authMiddleware.ts';
import { detectTextLanguage, generatePdfDocument } from './documentService.ts';
import { getQuizForClient, gradeQuizAttempt, listCourses } from './learningEngine.ts';
import { redactSensitiveText } from './monitoring.ts';
import { chunkText, cosineSimilarity, searchKnowledgeBase } from './ragEngine.ts';
import { HUSH_SKILLS, resolveSkillIdFromServiceRole } from './skillsEngine.ts';
import { resolveVoiceProfile } from './voiceService.ts';

test('all 13 required modular HUSH skills (including coding-agent, erm-systems-architect, and lc-os-governance) are configured with safety guardrails', () => {
  assert.equal(HUSH_SKILLS.length, 13);
  const codes = HUSH_SKILLS.map((s) => s.code);
  assert.ok(codes.includes('SKILL_01'));
  assert.ok(codes.includes('SKILL_05'));
  assert.ok(codes.includes('SKILL_10'));
  assert.ok(codes.includes('SKILL_11'));
  assert.ok(codes.includes('SKILL_12'));
  assert.ok(codes.includes('SKILL_13'));
  for (const s of HUSH_SKILLS) {
    assert.ok(s.instructions.length > 20);
    assert.ok(s.safetyGuardrails.length >= 1);
    assert.ok(s.testProcedure.length > 10);
  }
  const skillMdPath = path.resolve(process.cwd(), '.agents/skills/coding_agent/SKILL.md');
  assert.equal(fs.existsSync(skillMdPath), true);
  assert.match(fs.readFileSync(skillMdPath, 'utf8'), /name:\s*coding_agent/);

  const lcOsPath = path.resolve(process.cwd(), '.agents/skills/lc_os_governance/SKILL.md');
  assert.equal(fs.existsSync(lcOsPath), true);
  assert.match(fs.readFileSync(lcOsPath, 'utf8'), /name:\s*lc_os_governance/);
  assert.equal(
    fs.existsSync(path.resolve(process.cwd(), '.agents/skills/lc_os_governance/templates/running-document-template.md')),
    true
  );
});

test('skill router resolves Rwanda digital services, Cyber Cafe, Coding Agent, ERM, and LC-OS prompts accurately', () => {
  assert.equal(resolveSkillIdFromServiceRole('auto', 'How does Kashempuruza work?'), 'kashempuruza-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'Check RRA TIN and EBM'), 'rra-tax-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'MIFOTRA job recruitment'), 'mifotra-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'Imanza IECMS court filing'), 'imanza-judicial-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'Irembo birth certificate'), 'irembo-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'Help customer create Gmail'), 'email-expert');
  assert.equal(resolveSkillIdFromServiceRole('auto', 'Generate CV PDF and OCR'), 'document-expert');
  assert.equal(resolveSkillIdFromServiceRole('modern-tech', 'Teach AI basics'), 'modern-tech-expert');
  assert.equal(
    resolveSkillIdFromServiceRole('auto', 'Build a modern website using HTML, Angular, Node.js, Python, and C++'),
    'coding-agent'
  );
  assert.equal(
    resolveSkillIdFromServiceRole('auto', 'Design a Hospital Management System ERM with pharmacy and patient EMR'),
    'erm-systems-architect'
  );
  assert.equal(
    resolveSkillIdFromServiceRole('auto', 'Set up an LC-OS Running Document and Canonical Numbers with Repair Protocol'),
    'lc-os-governance'
  );
  assert.equal(resolveSkillIdFromServiceRole('coding-agent', 'Write a REST API'), 'coding-agent');
  assert.equal(resolveSkillIdFromServiceRole('erm-systems', 'Design billing schema'), 'erm-systems-architect');
  assert.equal(resolveSkillIdFromServiceRole('lc-os', 'Audit project'), 'lc-os-governance');
});

test('RAG engine chunks documents, computes similarity, and retrieves official records', async () => {
  const chunks = chunkText('Paragraph one.\n\n'.repeat(80), 400, 60);
  assert.ok(chunks.length >= 2);
  assert.equal(Math.round(cosineSimilarity([1, 0], [1, 0]) * 100), 100);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);

  const hits = await searchKnowledgeBase('Irembo Mobile Money National ID', 3);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].agency, 'Irembo');

  const kasheHits = await searchKnowledgeBase('Kashempuruza portal verification', 2);
  assert.ok(kasheHits.some((h) => h.verified === false));

  const ermHits = await searchKnowledgeBase('Hospital Management System ERM RBAC pharmacy', 2);
  assert.ok(ermHits.some((h) => h.agency === 'HUSH ERM Architect'));

  const codingHits = await searchKnowledgeBase('Angular Python C++ coding_agent crocbot', 2);
  assert.ok(codingHits.length >= 1);

  const lcosHits = await searchKnowledgeBase('LC-OS Canonical Numbers Repair Protocol Failure Taxonomy', 2);
  assert.ok(lcosHits.some((h) => h.agency === 'LivingFramework LC-OS'));
});

test('learning engine omits quiz answers from client payload and issues verifiable certificates on pass', () => {
  const courses = listCourses();
  assert.ok(courses.length >= 3);

  const clientQuiz = getQuizForClient('quiz-ict-basics');
  assert.ok(clientQuiz);
  assert.equal('correctIndex' in clientQuiz.questions[0], false);

  const failed = gradeQuizAttempt({
    quizId: 'quiz-ict-basics',
    answers: [3, 3, 3],
    recipientName: 'Test Worker',
  });
  assert.ok(failed);
  assert.equal(failed.passed, false);
  assert.equal(failed.certificate, undefined);

  const passed = gradeQuizAttempt({
    quizId: 'quiz-ict-basics',
    answers: [0, 1, 2],
    recipientName: 'Aline Uwase',
  });
  assert.ok(passed);
  assert.equal(passed.passed, true);
  assert.equal(passed.score, 100);
  assert.match(passed.certificate?.certificateCode || '', /^HSH-CERT-/);
});

test('document service generates genuine %PDF- binary (including Unicode punctuation) and detects multilingual text', async () => {
  const pdf = await generatePdfDocument({
    kind: 'cv',
    title: 'Sample CV — Kigali',
    authorName: 'Jean Claude • ICT',
    bodyText: 'PROFILE:\n“Experienced” Cyber Café worker → Irembo & RRA support… 🇷🇼',
  });
  assert.equal(pdf.mimeType, 'application/pdf');
  const header = Buffer.from(pdf.base64Pdf, 'base64').subarray(0, 5).toString('ascii');
  assert.equal(header, '%PDF-');

  assert.equal(detectTextLanguage('Muraho amakuru ndashaka serivisi za irembo'), 'rw');
  assert.equal(detectTextLanguage('Bonjour merci comment utiliser le document'), 'fr');
  assert.equal(detectTextLanguage('How do I troubleshoot an offline printer?'), 'en');
  assert.equal(
    detectTextLanguage('Create an LC-OS Running Document and Canonical Numbers ledger for my software or ERM project.'),
    'en'
  );

  const voiceRw = resolveVoiceProfile('Muraho ndashaka irembo');
  assert.equal(voiceRw.language, 'rw');
  assert.equal(voiceRw.bcp47, 'rw-RW');
});

test('security helpers enforce bootstrap admin role, redaction, and rate limiting', () => {
  assert.equal(
    resolveRoleForActor('u1', 'iremeairwanda@gmail.com', true),
    'super_admin'
  );
  assert.equal(resolveRoleForActor('u2', 'worker@cyber.rw', true), 'cyber_cafe_worker');

  const redacted = redactSensitiveText('AIzaSyA123456789012345678901234 sk-secret12345678901234 Bearer abc.def.ghi');
  assert.equal(redacted.includes('AIzaSy'), false);
  assert.equal(redacted.includes('sk-secret'), false);
  assert.equal(redacted.includes('abc.def.ghi'), false);

  const limiter = createRateLimiter(2);
  let statuses: number[] = [];
  const fakeRes = () => ({
    status(code: number) {
      statuses.push(code);
      return { json: () => undefined };
    },
  });
  let nextCount = 0;
  limiter({ actor: { uid: 'rate-user' } } as never, fakeRes() as never, () => { nextCount += 1; });
  limiter({ actor: { uid: 'rate-user' } } as never, fakeRes() as never, () => { nextCount += 1; });
  limiter({ actor: { uid: 'rate-user' } } as never, fakeRes() as never, () => { nextCount += 1; });
  assert.equal(nextCount, 2);
  assert.deepEqual(statuses, [429]);
});

test('Express HTTP API enforces auth/RBAC on admin routes and serves real courses & PDFs', async () => {
  const app = createHushApiApp();
  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; skillsCount: number };
    assert.equal(health.ok, true);
    assert.equal(health.skillsCount, 13);

    const previewHtml = '<!doctype html><html><body><h1>HUSH QR preview</h1><script>document.body.dataset.ready="yes"</script></body></html>';
    const createPreviewRes = await fetch(`${baseUrl}/api/previews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html: previewHtml }),
    });
    assert.equal(createPreviewRes.status, 201);
    const createdPreview = (await createPreviewRes.json()) as { id: string; expiresInSeconds: number };
    assert.ok(createdPreview.id);
    assert.equal(createdPreview.expiresInSeconds, 3600);

    const sharedPreviewRes = await fetch(`${baseUrl}/preview/${createdPreview.id}`);
    assert.equal(sharedPreviewRes.status, 200);
    const sharedPreviewHtml = await sharedPreviewRes.text();
    assert.match(sharedPreviewHtml, /sandbox="allow-scripts allow-forms"/);
    assert.match(sharedPreviewHtml, /HUSH QR preview/);

    const missingPreviewRes = await fetch(`${baseUrl}/preview/not-a-real-preview`);
    assert.equal(missingPreviewRes.status, 404);

    const workspaceLatestRes = await fetch(`${baseUrl}/api/auth/codespace/workspaces/latest`);
    assert.equal(workspaceLatestRes.status, 401);
    const workspaceSaveRes = await fetch(`${baseUrl}/api/auth/codespace/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized workspace', files: [{ path: 'index.html', language: 'html', code: '<h1>test</h1>' }] }),
    });
    assert.equal(workspaceSaveRes.status, 401);

    const executeWorkspaceRes = await fetch(`${baseUrl}/api/auth/codespace/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: 'workspace-abcdef123456', command: 'npm test' }),
    });
    assert.equal(executeWorkspaceRes.status, 401);

    // Protected endpoints must reject unauthenticated callers
    const adminRes = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(adminRes.status, 401);

    const configPatchRes = await fetch(`${baseUrl}/api/admin/config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maintenanceMode: true }),
    });
    assert.equal(configPatchRes.status, 401);

    const ingestRes = await fetch(`${baseUrl}/api/knowledge/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Test',
        agency: 'Irembo',
        content: 'Some content longer than twenty chars.',
      }),
    });
    assert.equal(ingestRes.status, 401);

    // Public learning & PDF generation endpoints
    const coursesRes = await fetch(`${baseUrl}/api/courses`);
    assert.equal(coursesRes.status, 200);

    const pdfRes = await fetch(`${baseUrl}/api/documents/generate-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'official_letter',
        title: 'Request Letter',
        bodyText: 'Dear Sir/Madam, please find attached my verified PDF.',
      }),
    });
    assert.equal(pdfRes.status, 200);
    const pdfData = (await pdfRes.json()) as { base64Pdf: string; mimeType: string };
    assert.equal(pdfData.mimeType, 'application/pdf');
    assert.ok(Buffer.from(pdfData.base64Pdf, 'base64').toString('ascii').startsWith('%PDF-'));

    const badPdfRes = await fetch(`${baseUrl}/api/documents/generate-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'image_to_pdf', title: 'Missing Image' }),
    });
    assert.equal(badPdfRes.status, 400);

    // Chat SSE stream distinguishes casual conversation vs task
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const chatRes = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', text: 'Muraho, umeze ute?' }],
          serviceRole: 'auto',
          deliveryMode: 'direct',
        }),
      });
      const chatBody = await chatRes.text();
      assert.match(chatBody, /"type":"intent_mode","mode":"conversation"/);
      assert.equal(chatBody.includes('"type":"action"'), false);

      const taskRes = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', text: 'Build a Hospital ERM API in Node.js' }],
          serviceRole: 'erm-systems',
          deliveryMode: 'direct',
        }),
      });
      const taskBody = await taskRes.text();
      assert.match(taskBody, /"type":"intent_mode","mode":"task"/);
    } finally {
      if (savedKey !== undefined) {
        process.env.GEMINI_API_KEY = savedKey;
      }
    }
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});
