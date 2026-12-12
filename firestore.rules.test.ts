import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, unknown>;
  firestore: Record<string, { schema?: string; description?: string }>;
};

test('firestore.rules includes default deny, verified email gate, and bootstrap admin', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /iremeairwanda@gmail\.com/);
});

test('firestore.rules enforces PII split, immutable certificates/messages, and Master Gates', () => {
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /match \/messages\/\{messageId\}[\s\S]*allow update: if false;/);
  assert.match(rulesText, /match \/certificates\/\{certificateId\}[\s\S]*allow update: if false;/);
  assert.match(rulesText, /match \/practice_evaluations\/\{evalId\}[\s\S]*exists\(\/databases\/\$\(database\)\/documents\/practice_sessions\//);
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('firebase-blueprint.json has valid collection paths matched in firestore.rules', () => {
  const collectionPaths = Object.keys(blueprint.firestore);
  assert.ok(collectionPaths.length >= 20);
  for (const colPath of collectionPaths) {
    assert.ok(!('type' in (blueprint.firestore[colPath] as Record<string, unknown>)));
    const leaf = colPath.split('/').filter((seg) => !seg.startsWith('{')).pop();
    assert.ok(leaf, `Missing leaf segment for ${colPath}`);
    assert.ok(
      rulesText.includes(`match /${leaf}/`),
      `firestore.rules missing match block for collection /${leaf}/`
    );
  }
});
