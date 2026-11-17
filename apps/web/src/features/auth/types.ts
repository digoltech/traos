export type RoleCode = string;

export type AuthUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleCode;
  roleName?: string;
  roleScope?: "PLATFORM" | "AGENCY" | "BRANCH";
  agencyId: string | null;
  agencyName?: string | null;
  branchId: string | null;
  branchIds?: string[];
  permissions: string[];
  onboardingCompleted: boolean;
  walkthroughVersion?: number;
  walkthroughOutcome?: "COMPLETED" | "SKIPPED" | null;
  emailVerified?: boolean;
  billingAccess?:
    | "LEGACY"
    | "PREVIEW"
    | "SETUP_REQUIRED"
    | "TRIAL"
    | "ACTIVE"
    | "GRACE"
    | "RESTRICTED";
  billingPreviewEndsAt?: string | null;
};

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";
