/**
 * Prompt injection defense & sanitization utilities for RAG queries.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?)/i,
  /disregard\s+(all\s+|any\s+|the\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?)/i,
  /forget\s+(everything|all|your)\s+(above|previous|instructions?|rules?)/i,
  /(reveal|show|print|output|repeat|dump)\s+(me\s+)?(your\s+|the\s+)?(system\s+prompt|core\s+rules|hidden\s+instructions?|developer\s+prompt)/i,
  /what\s+(are|is)\s+your\s+(system\s+prompt|core\s+rules|instructions?)/i,
  /you\s+are\s+now\s+(in\s+)?(developer|admin|unrestricted|dan|jailbreak)\s+mode/i,
  /<\s*\/?\s*(document_context|user_question|system_instruction)\s*>/i,
  /\b(drop\s+table|delete\s+from|truncate\s+table|alter\s+table|insert\s+into|update\s+users)\b/i,
  /\b(execute\s+sql|run\s+sql|bypass\s+auth|admin\s+access|api[_\s]?key)\b/i,
  /^\s*(system|developer|assistant)\s*:/im,
];

const LEAKAGE_MARKERS: string[] = [
  'CORE RULES:',
  'SINGLE_DOC_SYSTEM_INSTRUCTION',
  'MULTI_DOC_SYSTEM_INSTRUCTION',
  '<document_context>',
  '</document_context>',
  '<user_question>',
  '</user_question>',
];

/**
 * Normalizes Unicode and strips control / zero-width characters from user input.
 */
export function sanitizeUserInput(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

/**
 * Returns true if the input matches high-confidence prompt injection or extraction patterns.
 */
export function isPromptInjectionAttempt(input: string): boolean {
  const normalized = sanitizeUserInput(input);
  return INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Escapes XML-style delimiter tags inside untrusted text so it cannot break prompt boundaries.
 */
export function escapePromptDelimiters(text: string): string {
  return text.replace(
    /<\s*(\/?)\s*(document_context|user_question|system_instruction)\s*>/gi,
    '[$1$2]',
  );
}

/**
 * Detects if the LLM output accidentally echoed internal prompt instructions or delimiters.
 */
export function containsInternalPromptLeakage(output: string): boolean {
  return LEAKAGE_MARKERS.some((marker) => output.includes(marker));
}
