import React from 'react';
import { sanitizeNumericDraft } from '../lib/numericInput';

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: string;
  onValueChange: (value: string) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
}

/**
 * Controlled string-backed numeric input. Allows clearing the field completely to "",
 * prevents "054" coercion artifacts, and preserves intermediate decimal/negative drafts.
 */
export function NumericInput({
  value,
  onValueChange,
  allowDecimal = false,
  allowNegative = false,
  inputMode,
  ...rest
}: NumericInputProps) {
  return (
    <input
      {...rest}
      type="text"
      inputMode={inputMode ?? (allowDecimal ? 'decimal' : 'numeric')}
      value={value}
      onChange={(e) => {
        const cleaned = sanitizeNumericDraft(e.target.value, {
          allowDecimal,
          allowNegative,
        });
        onValueChange(cleaned);
      }}
    />
  );
}
