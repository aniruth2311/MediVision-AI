import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { runMedicalInfoAssistant } from './gemini.js';

test('runMedicalInfoAssistant intercepts emergencies without calling Gemini', async () => {
  const chatRes = await runMedicalInfoAssistant({
    message: 'I have severe crushing chest pain radiating to my left arm and trouble breathing',
    userRole: 'USER',
  });
  assert.equal(chatRes.emergencyAlert?.level, 'emergency');
  assert.equal(chatRes.fallbackUsed, false);
  assert.equal(chatRes.modelUsed, 'Clinical Safety Triage');
  assert.ok(chatRes.reply.includes('112'));
});

test('runMedicalInfoAssistant falls back cleanly when GEMINI_API_KEY is unset', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevGoogle = process.env.GOOGLE_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GOOGLE_API_KEY;

  try {
    const chatRes = await runMedicalInfoAssistant({
      message: 'What are the reasons for obesity?',
      userRole: 'USER',
    });
    assert.equal(chatRes.fallbackUsed, true);
    assert.ok(chatRes.references.length > 0);
    assert.ok(chatRes.reply.includes('verified clinical reference excerpts'));
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    else delete process.env.GEMINI_API_KEY;
    if (prevGoogle !== undefined) process.env.GOOGLE_API_KEY = prevGoogle;
    else delete process.env.GOOGLE_API_KEY;
  }
});

test('runMedicalInfoAssistant calls Gemini Interactions API and retries on 429 rate-limited model', async () => {
  const requestedModels: string[] = [];

  const mockServer = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      model?: string;
      input?: string;
      system_instruction?: string;
      store?: boolean;
    };
    if (parsed.model) requestedModels.push(parsed.model);

    if (parsed.model === 'gemini-3.5-flash-lite') {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 429,
            message: `Rate limit exceeded for model ${parsed.model}`,
            status: 'RESOURCE_EXHAUSTED',
          },
        }),
      );
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        id: 'inter-test-1',
        status: 'completed',
        model: parsed.model,
        steps: [
          {
            type: 'model_output',
            content: [
              {
                type: 'text',
                text: `Synthesized educational guidance via ${parsed.model}: review [1] and speak with your doctor.`,
              },
            ],
          },
        ],
      }),
    );
  });

  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const port = (mockServer.address() as AddressInfo).port;

  const prevGemini = process.env.GEMINI_API_KEY;
  const prevBaseUrl = process.env.GOOGLE_GEMINI_BASE_URL;
  process.env.GEMINI_API_KEY = 'test-gemini-api-key-123456';
  process.env.GOOGLE_GEMINI_BASE_URL = `http://127.0.0.1:${port}`;

  try {
    const chatRes = await runMedicalInfoAssistant({
      message: 'What everyday habits help maintain healthy glucose levels?',
      userRole: 'USER',
    });
    assert.equal(chatRes.fallbackUsed, false);
    assert.ok(requestedModels.includes('gemini-3.5-flash-lite'));
    assert.equal(requestedModels[requestedModels.length - 1], 'gemini-3.1-flash-lite');
    assert.ok(chatRes.modelUsed.includes('gemini-3.1-flash-lite'));
    assert.ok(chatRes.reply.includes('gemini-3.1-flash-lite'));
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    else delete process.env.GEMINI_API_KEY;
    if (prevBaseUrl !== undefined) process.env.GOOGLE_GEMINI_BASE_URL = prevBaseUrl;
    else delete process.env.GOOGLE_GEMINI_BASE_URL;
    await new Promise<void>((resolve, reject) => mockServer.close((err) => (err ? reject(err) : resolve())));
  }
});
