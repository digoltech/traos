// Opt-in deployment diagnostics. Never pass cookies, tokens, or user data here.
export function authDiagnostic(
  event: string,
  details: Record<string, string | number | boolean | null>,
) {
  if (process.env.AUTH_DEBUG !== "1") return;
  console.info("[auth-debug]", event, details);
}
