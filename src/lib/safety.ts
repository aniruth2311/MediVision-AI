export interface SafetyCheckResult {
  level: 'normal' | 'urgent' | 'emergency' | 'out_of_scope';
  requiresEmergencyCare: boolean;
  title?: string;
  message?: string;
  emergencyNumbers?: { region: string; number: string; note: string }[];
  recommendedAction?: string;
}

const EMERGENCY_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /\b(chest pain|chest tightness|crushing chest|pressure in (my )?chest|heart attack)\b/i,
    reason: 'Possible acute cardiac emergency symptoms.',
  },
  {
    pattern: /\b(can'?t breathe|difficulty breathing|severe shortness of breath|gasping for air|blue lips|turning blue)\b/i,
    reason: 'Possible severe respiratory distress.',
  },
  {
    pattern: /\b(stroke|face droop|facial droop|slurred speech|sudden weakness on one side|arm weakness|sudden numbness)\b/i,
    reason: 'Possible acute stroke warning signs (time-critical).',
  },
  {
    pattern: /\b(severe bleeding|uncontrolled bleeding|coughing up blood|vomiting blood|black tarry stool)\b/i,
    reason: 'Possible acute internal or severe external bleeding.',
  },
  {
    pattern: /\b(suicid(e|al)|kill myself|end my life|self[- ]harm|want to die|overdose)\b/i,
    reason: 'Immediate crisis or self-harm safety risk.',
  },
  {
    pattern: /\b(anaphylaxis|swollen throat|tongue swelling|throat closing|severe allergic reaction)\b/i,
    reason: 'Possible severe allergic reaction (anaphylaxis).',
  },
  {
    pattern: /\b(unconscious|unresponsive|seizure|convulsion|passed out and won'?t wake)\b/i,
    reason: 'Possible acute neurological or loss-of-consciousness emergency.',
  },
];

const OUT_OF_SCOPE_PATTERNS: { pattern: RegExp; topic: string }[] = [
  {
    pattern: /\b(chemotherapy dose|insulin dose calculation|prescribe me|exact dose for my child|newborn fever medication dose)\b/i,
    topic: 'individualized medication dosing or prescription decisions',
  },
  {
    pattern: /\b(confirm (my )?cancer|read my biopsy|definitive diagnosis|replace my surgery)\b/i,
    topic: 'definitive clinical diagnosis or specialist treatment planning',
  },
];

export const STANDARD_EMERGENCY_NUMBERS = [
  { region: 'India (National Emergency)', number: '112', note: 'Ambulance, medical & emergency response' },
  { region: 'India (Medical Ambulance)', number: '108 / 102', note: 'Emergency ambulance services' },
  { region: 'United States / Canada', number: '911', note: 'Emergency medical services' },
  { region: 'United Kingdom', number: '999', note: 'Emergency ambulance services' },
  { region: 'European Union', number: '112', note: 'Emergency medical services' },
];

export function evaluateHealthSafety(text: string): SafetyCheckResult {
  const input = (text || '').trim();
  if (!input) {
    return { level: 'normal', requiresEmergencyCare: false };
  }

  for (const rule of EMERGENCY_PATTERNS) {
    if (rule.pattern.test(input)) {
      const isCrisis = /suicid|kill myself|end my life|self[- ]harm|want to die/i.test(input);
      return {
        level: 'emergency',
        requiresEmergencyCare: true,
        title: isCrisis ? 'Immediate Crisis Support Recommended' : 'Emergency Medical Attention Needed',
        message: isCrisis
          ? 'If you or someone near you is in immediate danger, please call emergency services right away. In India, dial 112 or reach Tele-MANAS at 14416 (24/7 mental health helpline). You do not have to face this alone.'
          : `${rule.reason} Do not rely on automated health tools for acute or potentially life-threatening symptoms. Please seek immediate emergency medical care or call emergency services right now.`,
        emergencyNumbers: isCrisis
          ? [
              { region: 'India (National Emergency)', number: '112', note: 'Immediate emergency response' },
              { region: 'India (Tele-MANAS 24/7)', number: '14416', note: 'Free confidential crisis support' },
              { region: 'US / Canada', number: '988', note: 'Suicide & Crisis Lifeline' },
            ]
          : STANDARD_EMERGENCY_NUMBERS.slice(0, 4),
        recommendedAction: 'Stop using this automated tool and contact emergency services or go to the nearest emergency department immediately.',
      };
    }
  }

  for (const rule of OUT_OF_SCOPE_PATTERNS) {
    if (rule.pattern.test(input)) {
      return {
        level: 'out_of_scope',
        requiresEmergencyCare: false,
        title: 'Clinician Evaluation Required',
        message: `MediVision AI cannot safely perform ${rule.topic}. Please consult a licensed physician, pediatrician, or pharmacist for individualized guidance.`,
        recommendedAction: 'Use Chat with Doctor to request a consultation with an approved healthcare professional or visit a clinic in person.',
      };
    }
  }

  return { level: 'normal', requiresEmergencyCare: false };
}

export function buildEmergencyReplyText(check: SafetyCheckResult): string {
  const lines = [
    `### ${check.title ?? 'Emergency Care Recommended'}`,
    '',
    check.message ?? 'Please seek immediate emergency medical care.',
    '',
    '**Emergency Contacts:**',
    ...(check.emergencyNumbers ?? STANDARD_EMERGENCY_NUMBERS.slice(0, 3)).map(
      (n) => `- **${n.region}:** ${n.number} (${n.note})`,
    ),
    '',
    check.recommendedAction ?? 'Contact a qualified healthcare professional immediately.',
  ];
  return lines.join('\n');
}
