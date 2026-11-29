export const COMPANY_TOKEN = '{{company}}';

/** {{company}} in any case and with optional spaces: {{ Company }}. */
const COMPANY_PATTERN = /\{\{\s*company\s*\}\}/gi;
/** Any {{...}} placeholder. */
const PLACEHOLDER_PATTERN = /\{\{[^{}]*\}\}/g;

/** Replaces every {{company}} token (any case, optional spaces) with the company name. */
export function renderCompany(text: string, company: string): string {
  return text.replace(COMPANY_PATTERN, () => company);
}

/** Placeholders other than {{company}}, e.g. "{{name}}" — they would reach the recruiter as-is. */
export function unknownPlaceholders(text: string): string[] {
  const all = text.match(PLACEHOLDER_PATTERN) ?? [];
  return [...new Set(all.filter((p) => !new RegExp(COMPANY_PATTERN.source, 'i').test(p)))];
}

/** Any {{...}} still left after rendering. */
export function leftoverPlaceholders(text: string): string[] {
  return [...new Set(text.match(PLACEHOLDER_PATTERN) ?? [])];
}
