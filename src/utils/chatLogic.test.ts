import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeAllActions,
  createChatSession,
  createQuestionCard,
  deriveChatTitle,
  deserializeState,
  formatClarificationSummary,
  getThreadMascotSlot,
  selectQuestionOption,
  stepQuestionCard,
  truncateMessagesForEdit,
  truncateMessagesForRegenerate,
  upsertActionStep,
  validateAttachmentFile,
  type ChatMessage,
} from './chatLogic';

test('deriveChatTitle trims and truncates long prompts cleanly', () => {
  assert.equal(deriveChatTitle('  Hello Hush  '), 'Hello Hush');
  assert.equal(deriveChatTitle('', true), 'Visual attachment');
  const long = 'A'.repeat(50);
  assert.equal(deriveChatTitle(long).length, 37);
  assert.ok(deriveChatTitle(long).endsWith('…'));
});

test('createChatSession initializes empty chat with derived title', () => {
  const chat = createChatSession('Build an analytics dashboard', false, 'c1');
  assert.equal(chat.id, 'c1');
  assert.equal(chat.title, 'Build an analytics dashboard');
  assert.deepEqual(chat.messages, []);
  assert.equal(chat.card, null);
});

test('question card selection, stepping, and summary formatting work accurately', () => {
  const card = createQuestionCard([
    {
      prompt: 'What is the dashboard for?',
      options: [
        { title: 'Analytics', subtitle: 'Charts and KPIs' },
        { title: 'Projects', subtitle: 'Tasks and lists' },
      ],
    },
    {
      prompt: 'Which style?',
      options: [
        { title: 'Dark', subtitle: 'Low glare' },
        { title: 'Light', subtitle: 'Bright and airy' },
      ],
    },
  ]);
  assert.ok(card);

  const selected = selectQuestionOption(card, 0);
  assert.equal(selected.selections[0], 0);

  // Toggling same option unselects
  const unselected = selectQuestionOption(selected, 0);
  assert.equal(unselected.selections[0], null);

  const step1 = stepQuestionCard(selected, 1);
  assert.equal(step1.finished, false);
  assert.equal(step1.card.currentIndex, 1);

  const step2 = stepQuestionCard(step1.card, 1);
  assert.equal(step2.finished, true);

  const summary = formatClarificationSummary(step1.card);
  assert.match(summary, /Analytics/);
  assert.match(summary, /Skipped/);
});

test('truncateMessagesForEdit and truncateMessagesForRegenerate slice conversation cleanly', () => {
  const msgs: ChatMessage[] = [
    { id: '1', role: 'user', text: 'First question' },
    { id: '2', role: 'assistant', text: 'First answer' },
    { id: '3', role: 'user', text: 'Second question' },
    { id: '4', role: 'assistant', text: 'Second answer' },
  ];

  const edited = truncateMessagesForEdit(msgs, 2);
  assert.equal(edited.editedText, 'Second question');
  assert.equal(edited.remaining.length, 2);

  const regen = truncateMessagesForRegenerate(msgs, 3);
  assert.equal(regen.length, 3);
  assert.equal(regen[2].text, 'Second question');
});

test('validateAttachmentFile accepts valid images and text files and rejects oversized or unsupported files', () => {
  assert.deepEqual(
    validateAttachmentFile({ name: 'photo.png', size: 1024, type: 'image/png' }),
    { ok: true, kind: 'image' }
  );
  assert.deepEqual(
    validateAttachmentFile({ name: 'notes.md', size: 512, type: '' }),
    { ok: true, kind: 'text' }
  );
  const tooBig = validateAttachmentFile({ name: 'huge.png', size: 10 * 1024 * 1024, type: 'image/png' });
  assert.equal(tooBig.ok, false);
  const badType = validateAttachmentFile({ name: 'archive.zip', size: 500, type: 'application/zip' });
  assert.equal(badType.ok, false);
});

test('deserializeState recovers safely from malformed JSON', () => {
  const fallback = deserializeState('{bad json');
  assert.equal(fallback.theme, 'dark');
  assert.deepEqual(fallback.chats, []);
});

test('getThreadMascotSlot moves mascot off previous replies when answering follow-up requests', () => {
  const turn1Done: ChatMessage[] = [
    { id: 'u1', role: 'user', text: 'Hi' },
    { id: 'a1', role: 'assistant', text: 'Hello!' },
  ];
  assert.deepEqual(getThreadMascotSlot(turn1Done, false, false), {
    location: 'message',
    messageIndex: 1,
    isStreaming: false,
  });

  // User sends second question -> mascot must leave a1 and move down to pending row
  const turn2Waiting: ChatMessage[] = [
    ...turn1Done,
    { id: 'u2', role: 'user', text: 'Second question' },
  ];
  assert.deepEqual(getThreadMascotSlot(turn2Waiting, true, false), {
    location: 'pending',
  });

  // Assistant starts streaming second answer -> mascot is only on index 3, not index 1
  const turn2Streaming: ChatMessage[] = [
    ...turn2Waiting,
    { id: 'a2', role: 'assistant', text: 'Working...' },
  ];
  assert.deepEqual(getThreadMascotSlot(turn2Streaming, true, false), {
    location: 'message',
    messageIndex: 3,
    isStreaming: true,
  });

  // Card shown -> mascot moves down to card header
  assert.deepEqual(getThreadMascotSlot(turn2Streaming, false, true), {
    location: 'card',
  });
});

test('upsertActionStep transitions previous active action to done and completeAllActions finishes all', () => {
  const s1 = upsertActionStep([], { step: 'thinking', label: "I'm thinking..." });
  assert.equal(s1.length, 1);
  assert.equal(s1[0].status, 'active');

  const s2 = upsertActionStep(s1, { step: 'collecting', label: 'Collecting data...' });
  assert.equal(s2.length, 2);
  assert.equal(s2[0].status, 'done');
  assert.equal(s2[1].status, 'active');

  const s3 = upsertActionStep(s2, { step: 'searching', label: 'Searching real information...' });
  assert.equal(s3[1].status, 'done');
  assert.equal(s3[2].status, 'active');

  const done = completeAllActions(s3);
  assert.ok(done.every((a) => a.status === 'done'));
});


test('deserializeState preserves provider:model selections and migrates legacy model values', () => {
  const selected = deserializeState(JSON.stringify({ model: 'openrouter:openrouter/auto' }));
  assert.equal(selected.model, 'openrouter:openrouter/auto');
  const legacy = deserializeState(JSON.stringify({ model: 'hush-mini' }));
  assert.equal(legacy.model, 'gemini:gemini-3.5-flash-lite');

  const retiredGemini = deserializeState(JSON.stringify({ model: 'gemini:gemini-2.5-flash' }));
  assert.equal(retiredGemini.model, 'gemini:gemini-3.5-flash-lite');
});
