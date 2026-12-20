import { GoogleGenAI } from '@google/genai';
import { retrieveEvidenceReferences, type EvidenceReference } from '../src/data/evidenceSources.js';
import {
  buildEmergencyReplyText,
  evaluateHealthSafety,
  type SafetyCheckResult,
} from '../src/lib/safety.js';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const CANDIDATE_GEMINI_MODELS = [
  DEFAULT_GEMINI_MODEL,
  'gemini-3.1-flash-lite',
  'gemini-4-hydrogen',
] as const;

let sharedClient: GoogleGenAI | null = null;
let sharedClientApiKey: string | null = null;

function getAssistantClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!sharedClient || sharedClientApiKey !== apiKey) {
    sharedClient = new GoogleGenAI({ apiKey });
    sharedClientApiKey = apiKey;
  }
  return sharedClient;
}

function extractInteractionText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  const direct = interaction.output_text?.trim();
  if (direct) return direct;

  const steps = interaction.steps ?? [];
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    const text = step.content
      .filter((item) => item?.type === 'text' && typeof item.text === 'string')
      .map((item) => item.text ?? '')
      .join('')
      .trim();
    if (text) return text;
  }
  return '';
}

function isRetryableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : undefined;
  return (
    status === 404 ||
    status === 429 ||
    status === 503 ||
    status === 500 ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('not found') ||
    msg.includes('not supported') ||
    msg.includes('unknown model') ||
    msg.includes('invalid model') ||
    msg.includes('unavailable')
  );
}

async function synthesizeWithGemini(
  client: GoogleGenAI,
  prompt: string,
  systemInstruction: string,
): Promise<{ reply: string; modelUsed: string }> {
  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const candidates = configuredModel
    ? [configuredModel]
    : [...CANDIDATE_GEMINI_MODELS];

  let lastError: unknown;
  for (let idx = 0; idx < candidates.length; idx += 1) {
    const model = candidates[idx];
    try {
      const interaction = await client.interactions.create({
        model,
        input: prompt,
        system_instruction: systemInstruction,
        store: false,
      });
      const reply = extractInteractionText(interaction);
      if (!reply) {
        throw new Error(`Empty response returned by ${model}.`);
      }
      return { reply, modelUsed: model };
    } catch (err) {
      lastError = err;
      const hasNextCandidate = idx < candidates.length - 1;
      if (hasNextCandidate && isRetryableModelError(err)) {
        console.warn(
          `Gemini model ${model} failed (${err instanceof Error ? err.message : 'unknown error'}); retrying next model.`,
        );
        continue;
      }
      throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Gemini synthesis failed.');
}

export interface AssistantChatResponse {
  reply: string;
  answer: string;
  references: EvidenceReference[];
  citations: EvidenceReference[];
  modelUsed: string;
  safetyNotice: string;
  disclaimer: string;
  emergencyAlert: SafetyCheckResult | null;
  fallbackUsed: boolean;
}

function buildReferenceFallback(question: string, references: EvidenceReference[]): string {
  if (references.length === 0) {
    return 'I could not connect to the live medical information service right now. Please check trusted public health portals such as WHO, CDC, NHS, MedlinePlus, or ICMR-NIN, and speak with a licensed clinician for personal medical guidance.';
  }

  const lines = references.map(
    (ref, idx) => `- **${ref.title}** (${ref.source}, ${ref.year}) [${idx + 1}]: ${ref.excerpt}`,
  );
  return [
    `Live AI synthesis is temporarily unavailable, so here are verified clinical reference excerpts related to "${question.slice(0, 100)}":`,
    '',
    ...lines,
    '',
    '**Next steps:** Review these public health references and discuss any personal symptoms or risk factors with a qualified healthcare professional.',
  ].join('\n');
}

export async function runMedicalInfoAssistant(params: {
  message: string;
  history?: { sender: 'user' | 'assistant'; content: string }[];
  userRole?: string;
}): Promise<AssistantChatResponse> {
  const safetyNotice =
    'Educational healthcare information only — not a substitute for professional medical diagnosis, prescribing, or emergency care.';
  const safety = evaluateHealthSafety(params.message);
  const references = retrieveEvidenceReferences(params.message, 4);

  // Immediately intercept emergencies with India 112 & international numbers
  if (safety.level === 'emergency') {
    const urgentReply = buildEmergencyReplyText(safety);
    return {
      reply: urgentReply,
      answer: urgentReply,
      references,
      citations: references,
      modelUsed: 'Clinical Safety Triage',
      safetyNotice,
      disclaimer: safetyNotice,
      emergencyAlert: safety,
      fallbackUsed: false,
    };
  }

  const client = getAssistantClient();
  if (!client) {
    const fallback = buildReferenceFallback(params.message, references);
    return {
      reply: fallback,
      answer: fallback,
      references,
      citations: references,
      modelUsed: 'Curated Public Health References',
      safetyNotice,
      disclaimer: safetyNotice,
      emergencyAlert: safety.level === 'out_of_scope' || safety.level === 'urgent' ? safety : null,
      fallbackUsed: true,
    };
  }

  const contextBlock = references
    .map(
      (ref, idx) =>
        `[${idx + 1}] ${ref.title} — ${ref.source} (${ref.year})\nExcerpt: ${ref.excerpt}\nURL: ${ref.url}`,
    )
    .join('\n\n');

  const systemInstruction = [
    'You are the MediVision AI Medical Information Assistant, providing clear, calm, evidence-oriented healthcare education.',
    'Rules:',
    '1. Answer directly, accurately, and practically using plain-spoken structure (short headings and bullet points).',
    '2. Tailor depth to the reader role (patient vs healthcare professional) while staying empathetic.',
    '3. Never issue a definitive diagnosis, invent citations, prescribe specific medication dosages, or claim to replace a licensed clinician.',
    '4. If symptoms suggest emergency risk, instruct calling emergency services (India: 112 / 108; Tele-MANAS 14416 for mental health crisis; US: 911; UK: 999) immediately first.',
    '5. Ground explanations using ONLY the retrieved clinical references provided below, citing them inline as [1], [2], etc. Do not invent fake URLs or studies.',
    '6. End with a short "When to speak with a doctor" section listing practical next steps.',
    '',
    'Retrieved Clinical Reference Context:',
    contextBlock || 'No specific local excerpt matched; provide general WHO/CDC/NHS/NIH/ICMR-aligned education without fabricating URLs.',
  ].join('\n');

  const historyLines = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.content.slice(0, 800)}`)
    .join('\n');

  const prompt = historyLines
    ? `Recent conversation:\n${historyLines}\n\nQuestion (${params.userRole ?? 'patient'} context): ${params.message}`
    : `Question (${params.userRole ?? 'patient'} context): ${params.message}`;

  try {
    const { reply, modelUsed } = await synthesizeWithGemini(client, prompt, systemInstruction);

    return {
      reply,
      answer: reply,
      references,
      citations: references,
      modelUsed: `Clinical Reference Assistant (${modelUsed})`,
      safetyNotice,
      disclaimer: safetyNotice,
      emergencyAlert: safety.level === 'out_of_scope' || safety.level === 'urgent' ? safety : null,
      fallbackUsed: false,
    };
  } catch (err) {
    console.warn('Medical assistant AI fallback engaged:', err instanceof Error ? err.message : 'unknown error');
    const fallback = buildReferenceFallback(params.message, references);
    return {
      reply: fallback,
      answer: fallback,
      references,
      citations: references,
      modelUsed: 'Curated Public Health References (Fallback)',
      safetyNotice,
      disclaimer: safetyNotice,
      emergencyAlert: safety.level === 'out_of_scope' || safety.level === 'urgent' ? safety : null,
      fallbackUsed: true,
    };
  }
}
