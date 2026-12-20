export interface SanitizeNumericOptions {
  allowDecimal?: boolean;
  allowNegative?: boolean;
}

export interface ParseNumericOptions {
  label: string;
  min?: number;
  max?: number;
  integer?: boolean;
  required?: boolean;
}

export type ParseNumericResult =
  | { ok: true; value: number | undefined }
  | { ok: false; error: string };

/**
 * Sanitizes free-form numeric text while typing without coercing "" to "0",
 * stripping trailing decimals ("5."), or adding leading zeros.
 */
export function sanitizeNumericDraft(
  raw: string,
  options: SanitizeNumericOptions = {},
): string {
  const { allowDecimal = false, allowNegative = false } = options;
  if (raw === '') return '';

  let result = '';
  let seenDecimal = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (allowDecimal && ch === '.' && !seenDecimal) {
      result += '.';
      seenDecimal = true;
    } else if (allowNegative && ch === '-' && result.length === 0) {
      result += '-';
    }
  }

  return result;
}

/**
 * Parses and validates a string numeric draft upon form submission or calculation.
 */
export function parseNumericField(
  raw: string,
  options: ParseNumericOptions,
): ParseNumericResult {
  const trimmed = raw.trim();
  if (trimmed === '') {
    if (options.required) {
      return { ok: false, error: `${options.label} is required.` };
    }
    return { ok: true, value: undefined };
  }

  if (trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return { ok: false, error: `Please enter a valid number for ${options.label}.` };
  }

  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) {
    return { ok: false, error: `Please enter a valid number for ${options.label}.` };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { ok: false, error: `Please enter a valid number for ${options.label}.` };
  }

  if (options.integer && !Number.isInteger(parsed)) {
    return { ok: false, error: `${options.label} must be a whole number.` };
  }

  if (typeof options.min === 'number' && parsed < options.min) {
    return { ok: false, error: `${options.label} must be at least ${options.min}.` };
  }

  if (typeof options.max === 'number' && parsed > options.max) {
    return { ok: false, error: `${options.label} must be at most ${options.max}.` };
  }

  return { ok: true, value: parsed };
}
