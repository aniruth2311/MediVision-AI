import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNumericField, sanitizeNumericDraft } from './numericInput';

test('numeric draft editing: deleting "32" leaves empty string and typing "54" yields "54" (never "054")', () => {
  let draft = '32';
  // Backspace once -> "3"
  draft = sanitizeNumericDraft(draft.slice(0, -1));
  assert.equal(draft, '3');
  // Backspace again -> ""
  draft = sanitizeNumericDraft(draft.slice(0, -1));
  assert.equal(draft, '');
  // User types "5" then "4"
  draft = sanitizeNumericDraft(`${draft}5`);
  assert.equal(draft, '5');
  draft = sanitizeNumericDraft(`${draft}4`);
  assert.equal(draft, '54');

  const parsed = parseNumericField(draft, { label: 'Age', min: 18, max: 100, integer: true, required: true });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value, 54);
  }
});

test('numeric draft editing: decimal intermediate values and negative integers stay editable cleanly', () => {
  assert.equal(sanitizeNumericDraft('0.', { allowDecimal: true }), '0.');
  assert.equal(sanitizeNumericDraft('0.15', { allowDecimal: true }), '0.15');
  assert.equal(sanitizeNumericDraft('5.2.9', { allowDecimal: true }), '5.29');
  assert.equal(sanitizeNumericDraft('-12', { allowNegative: true }), '-12');
  assert.equal(sanitizeNumericDraft('-12', { allowNegative: false }), '12');
  assert.equal(sanitizeNumericDraft('abc34xy', { allowDecimal: false }), '34');
});

test('parseNumericField validates empty required vs optional, bounds, and whole numbers on submit', () => {
  const emptyReq = parseNumericField('', { label: 'Minutes per session', min: 5, max: 180, required: true });
  assert.equal(emptyReq.ok, false);

  const emptyOpt = parseNumericField('', { label: 'Pack-Years', min: 0, max: 150, required: false });
  assert.deepEqual(emptyOpt, { ok: true, value: undefined });

  const outOfRange = parseNumericField('3', { label: 'Age', min: 18, max: 100, required: true });
  assert.equal(outOfRange.ok, false);

  const badDot = parseNumericField('.', { label: 'Learning Rate', min: 0.01, max: 0.5, required: true });
  assert.equal(badDot.ok, false);

  const goodFloat = parseNumericField('.15', { label: 'Validation Split', min: 0.1, max: 0.25, required: true });
  assert.deepEqual(goodFloat, { ok: true, value: 0.15 });
});
