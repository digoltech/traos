import { SignJWT, jwtVerify } from "jose";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { Prisma, type User } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import type { AuthContext, SafeUser } from "../types/auth.js";
import { sendPasswordResetOtp } from "./email.service.js";
import { billingAccess, billingPreviewEndsAt } from "./billing-policy.js";
import type { Subscription } from "@prisma/client";
import {
  standardRoleNames,
  standardRolePermissions,
} from "@traos/shared/team-access";
import {
  assertAssignableRole,
  assertActiveBranch,
  assertManagedMember,
} from "./team-policy.js";

const secret = new TextEncoder().encode(environment.JWT_SECRET);

type UserWithAccess = User & {
  sessionId?: string;
  role: {
    code: string;
    name: string;
    scope: "PLATFORM" | "AGENCY" | "BRANCH";
    deletedAt?: Date | null;
    permissions: { permission: { code: string } }[];
  };
  agency?: {
    name: string;
    status: string;
    deletedAt?: Date | null;
    subscription?: Subscription | null;
  } | null;
  branch?: { status: string; deletedAt?: Date | null } | null;
};

export function accountIsActive(user: UserWithAccess) {
  const needsBranch =
    ["AGENCY_ADMIN", "BRANCH_ADMIN", "AGENT"].includes(user.role.code) ||
    user.role.scope === "BRANCH";
  return (
    user.status === "ACTIVE" &&
    !user.deletedAt &&
    !user.role.deletedAt &&
    !user.agency?.deletedAt &&
    !user.branch?.deletedAt &&
    user.agency?.status !== "INACTIVE" &&
    user.branch?.status !== "INACTIVE" &&
    (!needsBranch || Boolean(user.branchId))
  );
}

export function toAuthContext(user: UserWithAccess): AuthContext {
  return {
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role.code,
    roleName: standardRoleNames[user.role.code] ?? user.role.name,
    roleScope:
      user.role.code === "AGENCY_ADMIN"
        ? "AGENCY"
        : ["AGENT", "BRANCH_ADMIN"].includes(user.role.code)
          ? "BRANCH"
          : user.role.scope,
    agencyId: user.agencyId,
    agencyName: user.agency?.name ?? null,
    branchId: user.branchId,
    branchIds: user.branchIds?.length
      ? user.branchIds
      : user.branchId
        ? [user.branchId]
        : [],
    permissions: [
      ...(standardRolePermissions[user.role.code] ??
        user.role.permissions.map(({ permission }) => permission.code)),
    ],
    onboardingCompleted: user.onboardingCompleted,
    walkthroughVersion: user.walkthroughVersion,
    walkthroughOutcome: user.walkthroughOutcome as
      "COMPLETED" | "SKIPPED" | null,
    emailVerified: user.emailVerifiedAt !== null,
    sessionId: user.sessionId,
    billingAccess: billingAccess(user.agency?.subscription),
    billingPreviewEndsAt:
      billingPreviewEndsAt(user.agency?.subscription)?.toISOString() ?? null,
  };
}

export function toSafeUser(context: AuthContext): SafeUser {
  return {
    id: context.userId,
    email: context.email,
    firstName: context.firstName,
    lastName: context.lastName,
    role: context.role,
    roleName: context.roleName,
    roleScope: context.roleScope,
    agencyId: context.agencyId,
    agencyName: context.agencyName ?? null,
    branchId: context.branchId,
    branchIds:
      context.branchIds ?? (context.branchId ? [context.branchId] : []),
    permissions: context.permissions,
    onboardingCompleted: context.onboardingCompleted !== false,
    walkthroughVersion: context.walkthroughVersion ?? 0,
    walkthroughOutcome: context.walkthroughOutcome ?? null,
    emailVerified: context.emailVerified === true,
    billingAccess: context.billingAccess,
    billingPreviewEndsAt: context.billingPreviewEndsAt,
  };
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      agency: { select: { name: true, status: true, subscription: true } },
      branch: { select: { status: true } },
    },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      agency: { select: { name: true, status: true, subscription: true } },
      branch: { select: { status: true } },
    },
  });
}

export async function createSession(
  user: AuthContext,
  adminSession = false,
  recentPassword = true,
  client: Pick<Prisma.TransactionClient, "session"> = prisma,
  verifiedPasswordAt = new Date(),
  customerMfa = false,
) {
  if (user.role === "SUPER_ADMIN" && !adminSession)
    throw new Error("Admin session is required");
  if (adminSession && user.role !== "SUPER_ADMIN")
    throw new Error("Invalid admin role");
  if (
    !adminSession &&
    !customerMfa &&
    (await prisma.accountMfa.findUnique({ where: { userId: user.userId } }))
  )
    throw new Error("Two-factor verification is required");
  const sessionId = randomBytes(32).toString("hex");
  const ttlSeconds = adminSession ? 4 * 3600 : 24 * 3600;
  await client.session.create({
    data: {
      userId: user.userId,
      tokenHash: hashToken(sessionId),
      realm: adminSession ? "ADMIN" : "CUSTOMER",
      mfaVerifiedAt: customerMfa ? new Date() : null,
      reauthenticatedAt:
        adminSession && recentPassword ? verifiedPasswordAt : null,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    },
  });
  return new SignJWT({
    type: "session",
    realm: adminSession ? "ADMIN" : "CUSTOMER",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(adminSession ? "Traos-admin" : "Traos-customer")
    .setSubject(user.userId)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secret);
}

export async function verifySession(
  token: string,
  realm: "CUSTOMER" | "ADMIN" = "CUSTOMER",
) {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    ...(realm === "ADMIN" ? { audience: "Traos-admin" } : {}),
  });
  if (
    payload.type !== "session" ||
    (payload.realm ?? "CUSTOMER") !== realm ||
    typeof payload.sub !== "string" ||
    typeof payload.jti !== "string"
  )
    return null;
  const session = await prisma.session.findUnique({
    where: {
      tokenHash: hashToken(payload.jti),
      realm,
      ...(realm === "ADMIN"
        ? {
            lastSeenAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
          }
        : {}),
      userId: payload.sub,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      userId: true,
      mfaVerifiedAt: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        include: {
          role: {
            select: { code: true, name: true, scope: true, deletedAt: true },
          },
          agency: {
            select: {
              name: true,
              status: true,
              deletedAt: true,
              subscription: true,
            },
          },
          branch: { select: { status: true, deletedAt: true } },
        },
      },
    },
  });
  if (!sessionIsActive(session, payload.sub)) return null;
  const user = session!.user;
  if (
    realm === "CUSTOMER" &&
    (await prisma.accountMfa.findUnique({ where: { userId: user.id } })) &&
    !session!.mfaVerifiedAt
  )
    return null;
  if ((realm === "ADMIN") !== (user.role.code === "SUPER_ADMIN")) return null;
  if (realm === "ADMIN" && (!user.emailVerifiedAt || user.status !== "ACTIVE"))
    return null;
  if (realm === "ADMIN") {
    const touched = await prisma.session.updateMany({
      where: {
        id: session!.id,
        realm,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastSeenAt: { gt: new Date(Date.now() - 15 * 60 * 1000) },
      },
      data: { lastSeenAt: new Date() },
    });
    if (touched.count !== 1) return null;
  }
  // Standard-role permissions come from the shared contract. Custom roles still
  // read their current assignments from Postgres on each request.
  const permissions = standardRolePermissions[user.role.code]
    ? []
    : await prisma.rolePermission.findMany({
        where: { roleId: user.roleId },
        select: { permission: { select: { code: true } } },
      });
  return {
    ...user,
    sessionId: session!.id,
    role: { ...user.role, permissions },
  };
}

export function sessionIsActive(
  session: { userId: string; revokedAt: Date | null; expiresAt: Date } | null,
  userId: string,
  now = new Date(),
) {
  return Boolean(
    session &&
    session.userId === userId &&
    !session.revokedAt &&
    session.expiresAt > now,
  );
}

export async function revokeSession(token: string) {
  let sessionId: string | undefined;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    sessionId = typeof payload.jti === "string" ? payload.jti : undefined;
  } catch {
    return;
  }
  if (sessionId)
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(sessionId) },
      data: { revokedAt: new Date() },
    });
  if (sessionId)
    await prisma.browserPushSubscription.deleteMany({
      where: { session: { tokenHash: hashToken(sessionId) } },
    });
}

export async function revokeAllSessions(userId: string) {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.browserPushSubscription.deleteMany({ where: { userId } });
}

export async function verifyPassword(password: string, passwordHash: string) {
  return Bun.password.verify(password, passwordHash);
}

export async function hashPassword(password: string) {
  return Bun.password.hash(password, { algorithm: "argon2id" });
}

export async function registerUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  planSlug?: string;
  interval?: "monthly" | "yearly";
}) {
  const selectedPlanSlug = input.planSlug ?? "plus";
  const billingInterval = input.interval ?? "monthly";
  const { listBillingPlans } = await import("./billing.service.js");
  const catalog = await listBillingPlans();
  if (
    !catalog.configured ||
    !catalog.plans.some(
      (plan) =>
        plan.slug === selectedPlanSlug &&
        plan.prices.some((price) => price.interval === billingInterval),
    )
  ) {
    throw Object.assign(new Error("The selected plan is unavailable"), {
      statusCode: 400,
      code: "PLAN_UNAVAILABLE",
    });
  }
  const email = input.email.toLowerCase().trim();
  const role = await prisma.role.findUnique({
    where: { code: "AGENCY_ADMIN" },
  });
  if (!role) throw new Error("Agency owner role is not configured");
  const slug = `new-agency-${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (transaction) => {
      const agency = await transaction.agency.create({
        data: { name: "New agency", slug },
      });
      await transaction.subscription.create({
        data: {
          agencyId: agency.id,
          billingProvider: "RAZORPAY",
          selectedPlanSlug,
          billingInterval,
          planName: "Awaiting plan authorization",
        },
      });
      const branch = await transaction.branch.create({
        data: {
          agencyId: agency.id,
          name: "Branch 1",
          code: "MAIN",
        },
      });
      return transaction.user.create({
        data: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          email,
          passwordHash,
          roleId: role.id,
          agencyId: agency.id,
          branchId: branch.id,
          onboardingCompleted: false,
        },
        include: {
          agency: { include: { subscription: true } },
          role: { include: { permissions: { include: { permission: true } } } },
        },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const conflict = new Error(
        "An account with this email already exists",
      ) as Error & { statusCode?: number; code?: string };
      conflict.statusCode = 409;
      conflict.code = "CONFLICT";
      throw conflict;
    }
    throw error;
  }
}

export async function completeOnboarding(
  userId: string,
  input: { agencyName: string; branchName: string; phone?: string },
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });
  if (user?.role.code !== "AGENCY_ADMIN")
    throw new Error("Only agency owners can configure agency onboarding");
  if (!user || !user.agencyId || !user.branchId)
    throw new Error("Onboarding account is invalid");
  await prisma.$transaction([
    prisma.agency.update({
      where: { id: user.agencyId },
      data: { name: input.agencyName.trim() },
    }),
    prisma.branch.update({
      where: { id: user.branchId },
      data: {
        name: input.branchName.trim(),
        phone: input.phone?.trim() || undefined,
      },
    }),
    prisma.user.update({
      where: { id: userId },
      data: {
        phone: input.phone?.trim() || undefined,
        onboardingCompleted: true,
      },
    }),
  ]);
  const updated = await findUserById(userId);
  if (!updated) throw new Error("Unable to reload account");
  return toAuthContext(updated);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createEmailVerificationToken(
  userId: string,
  pendingEmail?: string,
) {
  const token = randomBytes(32).toString("hex");
  await prisma.emailVerificationToken.deleteMany({
    where: { userId, usedAt: null },
  });
  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      pendingEmail,
    },
  });
  return token;
}

export async function verifyEmail(token: string) {
  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date())
    throw new Error("This email confirmation link is invalid or expired");
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: record.pendingEmail
        ? { email: record.pendingEmail, emailVerifiedAt: new Date() }
        : { emailVerifiedAt: new Date() },
    }),
    prisma.emailVerificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    ...(record.pendingEmail
      ? [
          prisma.session.updateMany({
            where: { userId: record.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ]
      : []),
  ]);
  return { emailChanged: Boolean(record.pendingEmail) };
}

export async function resendEmailVerification(userId: string) {
  const user = await findUserById(userId);
  if (!user || user.emailVerifiedAt) return null;
  return { token: await createEmailVerificationToken(userId), user };
}

export async function acceptInvitation(token: string, password: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          agency: true,
          branch: true,
        },
      },
      invitedBy: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          agency: true,
          branch: true,
        },
      },
    },
  });
  if (
    !invitation ||
    invitation.acceptedAt ||
    invitation.expiresAt <= new Date()
  )
    throw new Error("This invitation is invalid or expired");
  if (
    !accountIsActive(invitation.user) ||
    !accountIsActive(invitation.invitedBy)
  )
    throw new Error("This invitation is no longer available");
  const inviter = toAuthContext(invitation.invitedBy);
  assertAssignableRole(inviter, invitation.user.role, invitation.agencyId);
  assertManagedMember(inviter, invitation.user);
  if (
    ["AGENCY_ADMIN", "BRANCH_ADMIN", "AGENT"].includes(
      invitation.user.role.code,
    ) ||
    invitation.user.role.scope === "BRANCH"
  )
    await assertActiveBranch(invitation.agencyId, invitation.user.branchId);
  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: invitation.userId },
      data: {
        passwordHash,
        emailVerifiedAt: new Date(),
        onboardingCompleted: true,
      },
    }),
    prisma.invitation.update({
      where: { id: invitation.id },
      data: { acceptedAt: new Date() },
    }),
  ]);
  const user = await findUserById(invitation.userId);
  if (!user) throw new Error("Unable to load invited account");
  return toAuthContext(user);
}

function randomOtp() {
  return String(randomInt(100000, 1000000));
}

export async function requestPasswordReset(
  email: string,
  purpose = "CUSTOMER",
) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });
  if (
    !user ||
    user.status !== "ACTIVE" ||
    (user.role.code === "SUPER_ADMIN") !== (purpose === "ADMIN")
  )
    return;
  await prisma.passwordResetOtp.deleteMany({
    where: { userId: user.id, usedAt: null },
  });
  const otp = randomOtp();
  const record = await prisma.passwordResetOtp.create({
    data: {
      userId: user.id,
      email: normalizedEmail,
      purpose,
      codeHash: await hashPassword(otp),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });
  try {
    await sendPasswordResetOtp(normalizedEmail, otp, purpose === "ADMIN");
  } catch (error) {
    await prisma.passwordResetOtp.delete({ where: { id: record.id } });
    throw error;
  }
}

export async function verifyPasswordResetOtp(
  email: string,
  otp: string,
  purpose = "CUSTOMER",
) {
  const record = await prisma.passwordResetOtp.findFirst({
    where: {
      email: email.toLowerCase().trim(),
      purpose,
      user: {
        status: "ACTIVE",
        role: {
          code: purpose === "ADMIN" ? "SUPER_ADMIN" : { not: "SUPER_ADMIN" },
        },
      },
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    record.attempts >= 5 ||
    !(await verifyPassword(otp, record.codeHash))
  ) {
    if (record)
      await prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
    const error = new Error("The reset code is invalid or expired") as Error & {
      statusCode?: number;
      code?: string;
    };
    error.statusCode = 400;
    error.code = "INVALID_OTP";
    throw error;
  }
  await prisma.passwordResetOtp.update({
    where: { id: record.id },
    data: { verifiedAt: new Date() },
  });
}

export async function resetPassword(
  email: string,
  otp: string,
  password: string,
  purpose = "CUSTOMER",
) {
  const normalizedEmail = email.toLowerCase().trim();
  const record = await prisma.passwordResetOtp.findFirst({
    where: {
      email: normalizedEmail,
      purpose,
      user: {
        status: "ACTIVE",
        role: {
          code: purpose === "ADMIN" ? "SUPER_ADMIN" : { not: "SUPER_ADMIN" },
        },
      },
      usedAt: null,
      verifiedAt: { not: null },
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (
    !record ||
    record.attempts >= 5 ||
    !(await verifyPassword(otp, record.codeHash))
  ) {
    if (record)
      await prisma.passwordResetOtp.updateMany({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
    const error = new Error(
      "Verify the reset code before choosing a new password",
    ) as Error & { statusCode?: number; code?: string };
    error.statusCode = 400;
    error.code = "RESET_NOT_VERIFIED";
    throw error;
  }
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordResetOtp.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        verifiedAt: { not: null },
        attempts: { lt: 5 },
        expiresAt: { gt: new Date() },
      },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1)
      throw Object.assign(new Error("Reset code is invalid or expired"), {
        statusCode: 400,
        code: "INVALID_OTP",
      });
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (purpose === "ADMIN")
      await tx.adminChallenge.updateMany({
        where: { userId: record.userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
  });
}
