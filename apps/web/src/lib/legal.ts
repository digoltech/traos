type LegalEnvironment = Readonly<Record<string, string | undefined>>;

export function approvedPrivacyNotice(env: LegalEnvironment = process.env) {
  if (env.PRIVACY_POLICY_APPROVED !== "true") return null;
  const legalName = env.PRIVACY_LEGAL_NAME?.trim();
  const address = env.PRIVACY_POSTAL_ADDRESS?.trim();
  const email = env.PRIVACY_EMAIL?.trim();
  const retention = env.PRIVACY_RETENTION_SUMMARY?.trim();
  if (
    !legalName ||
    !address ||
    !email ||
    !retention ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    return null;
  return { legalName, address, email, retention };
}
