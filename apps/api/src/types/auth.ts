export type AuthContext = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  roleName?: string;
  roleScope?: "PLATFORM" | "AGENCY" | "BRANCH";
  agencyId: string | null;
  agencyName?: string | null;
  branchId: string | null;
  permissions: string[];
  onboardingCompleted?: boolean;
  emailVerified?: boolean;
  billingAccess?: import("../services/billing-policy.js").BillingAccess;
  billingPreviewEndsAt?: string | null;
  sessionId?: string;
};

export type SafeUser = Omit<
  AuthContext,
  "userId" | "permissions" | "sessionId"
> & {
  id: string;
  permissions: string[];
};
