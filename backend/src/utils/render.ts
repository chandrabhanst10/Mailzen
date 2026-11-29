export const COMPANY_TOKEN = '{{company}}';

/** Replaces every exact, case-sensitive {{company}} token. */
export function renderCompany(text: string, company: string): string {
  return text.split(COMPANY_TOKEN).join(company);
}
