export type ApiHealthResponse = {
  success: boolean;
  message: string;
};

export type NavigationItem = {
  label: string;
  path: string;
  icon: string;
};

export type FinanceMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "UPI" | "OTHER";
export type SettlementParty = "AGENT" | "OPERATOR";
export type NotificationPreferences = {
  inApp: boolean;
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  browser?: boolean;
  categories?: Partial<
    Record<NotificationCategory, { email: boolean; browser: boolean }>
  >;
};
export const notificationCategories = [
  "bookings",
  "cancellationRequests",
  "cancellationResults",
  "trial",
  "subscriptionChanges",
  "payments",
] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export const notificationCategoryLabels: Record<NotificationCategory, string> =
  {
    bookings: "Booking confirmations",
    cancellationRequests: "Cancellation requests requiring review",
    cancellationResults: "Cancellation approvals and rejections",
    trial: "Trial start and ending reminders",
    subscriptionChanges: "Scheduled subscription changes",
    payments: "Payments and billing status",
  };
export type AgencyBranding = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  brandColor: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  gstNumber: string | null;
  websiteUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  xUrl: string | null;
  linkedinUrl: string | null;
  currency: string;
  defaultFare: number | string;
};
export type SubscriptionContract = {
  billingProvider?: string;
  id: string;
  agencyId: string;
  planName: string;
  requestedPlanName: string | null;
  requestedPrice: number | string | null;
  status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  price: number | string;
  currency: string;
  trialEndsAt: string | null;
  periodEndsAt: string | null;
};
export type FinanceSettingsContract = {
  agencyId?: string;
  gstRate: number | string;
  gstAfterDiscount: boolean;
  commissionType: "FIXED" | "PERCENTAGE";
  commissionValue: number | string;
  tiers: {
    hoursBeforeDeparture: number | string;
    feePercent: number | string;
  }[];
};
export type FinanceReportFilters = {
  from?: string;
  to?: string;
  agencyId?: string;
  branchId?: string;
  agentId?: string;
  tripId?: string;
};
export type FinanceReportResponse = {
  meta: { page: number; limit: number; total: number; totalPages: number };
  branches: {
    branchId: string;
    count: number;
    cancellations: number;
    value: number;
    refunds: number;
  }[];
  dailySales: { day: string; count: number; value: number }[];
  totals: {
    bookings: number;
    revenue: number | string;
    refunds: number | string;
    cancellations: number;
    commission: number;
    occupancyPercent: number;
  };
  bookings: {
    id: string;
    pnr: string;
    branchId: string;
    status: string;
    totalAmount: number | string;
    taxAmount: number | string;
    commissionAmount: number | string;
    createdAt: string;
    cancellation: {
      eligibleRefund: number | string;
      feeAmount: number | string;
    } | null;
    refunds: { amount: number | string }[];
  }[];
};

export const signupPlanOffers = [
  {
    slug: "plus",
    name: "Plus",
    monthlyPaise: 99_900,
    yearlyPaise: 999_000,
    features: [
      "Routes, buses, trips and seat layouts",
      "Bookings, passenger records and ticket lookup",
      "Branches, staff roles and access controls",
      "Collections, cancellations and finance reports",
    ],
  },
  {
    slug: "pro",
    name: "Pro",
    monthlyPaise: 199_900,
    yearlyPaise: 1_999_000,
    features: [
      "Everything in Plus",
      "AI integration for operational insights",
      "Advanced finance and performance reporting",
      "Priority onboarding and support",
    ],
  },
] as const;
