/** One address: a single @, no whitespace, a dot in the domain with text around every dot. At most 254 characters. */
export function isContactEmail(value: string | undefined): value is string {
  return value !== undefined && value.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(value);
}

/** Why a build with these variables must stop, or null when it may go ahead. Never repeats a value. */
export function buildEnvProblem(env: Record<string, string | undefined>): string | null {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return null;
  if (isContactEmail(env.VITE_CONTACT_EMAIL)) return null;
  return 'VITE_CONTACT_EMAIL is missing or is not a single email address. When VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set, set VITE_CONTACT_EMAIL to the address people can write to about their data, such as <your-contact-address>. The privacy page shows it.';
}
