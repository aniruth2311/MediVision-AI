import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces rules_version 2 and default-deny catch-all', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules enforces exactly three canonical roles without researcher', () => {
  assert.match(rulesText, /\['ADMIN', 'HEALTHCARE_PROFESSIONAL', 'USER'\]/);
  assert.doesNotMatch(rulesText, /researcher/i);
});

test('firestore.rules enforces email verification for bootstrap admin and PII isolation', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /allow list: if false;/);
});

test('firestore.rules enforces role immutability, status immutability, and admin-only datasets', () => {
  assert.match(rulesText, /incoming\(\)\.role == 'USER'/);
  assert.match(rulesText, /incoming\(\)\.role == existing\(\)\.role/);
  assert.match(rulesText, /incoming\(\)\.status == existing\(\)\.status/);
  assert.match(rulesText, /match \/datasets\/\{datasetId\}[\s\S]*allow get, list: if isAdmin\(\);/);
});

test('firestore.rules validates IDs, timestamps, and blocks audit log tampering', () => {
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /match \/activity_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});
