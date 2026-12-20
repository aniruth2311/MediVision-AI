import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEmergencyReplyText, evaluateHealthSafety } from './safety.js';

test('safety module detects cardiac emergency and includes India 112', () => {
  const res = evaluateHealthSafety('I have crushing chest pain and cannot breathe');
  assert.equal(res.level, 'emergency');
  const text = buildEmergencyReplyText(res);
  assert.ok(text.includes('112'));
  assert.ok(text.includes('108'));
});

test('safety module handles routine educational question normally', () => {
  const res = evaluateHealthSafety('What are the reasons for obesity?');
  assert.equal(res.level, 'normal');
});
