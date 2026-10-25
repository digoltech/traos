import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import type { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma.js";
import {
  accountIsActive,
  findUserById,
  createSession,
  toAuthContext,
  verifyPassword,
} from "./auth.service.js";
import {
  authenticator,
  newSecret,
  encryptSecret,
  decryptSecret,
  digest,
  recoveryCodes,
  verifiedStep,
} from "./admin-crypto.js";
export function adminError(
  message = "Verification is invalid or expired",
  statusCode = 401,
) {
  return Object.assign(new Error(message), {
    statusCode,
    code: "ADMIN_VERIFICATION_FAILED",
  });
}
const accessInclude = {
  role: { include: { permissions: { include: { permission: true } } } },
  agency: { include: { subscription: true } },
  branch: true,
} satisfies Prisma.UserInclude;
export async function beginChallenge(
  userId: string,
  email: string,
  replace = false,
  passwordHash?: string,
) {
  const passwordVersion = digest(
    passwordHash ?? (await checkAdmin(userId)).passwordHash,
  );
  const credential = await prisma.adminCredential.findUnique({
    where: { userId },
  });
  const enroll = replace || !credential;
  const secret = enroll ? newSecret() : null;
  // Validate the encryption key even when verifying an existing authenticator.
  const encryptedSecret = secret ? encryptSecret(secret) : null;
  const token = randomBytes(32).toString("hex");
  await prisma.adminChallenge.create({
    data: {
      tokenHash: digest(token),
      userId,
      purpose: replace ? "REPLACE" : enroll ? "ENROLL" : "LOGIN",
      encryptedSecret,
      credentialVersion: credential?.version,
      passwordVersion,
      expiresAt: new Date(Date.now() + 5 * 60000),
    },
  });
  return {
    token,
    enrollment: enroll,
    ...(secret
      ? {
          secret,
          qr: await QRCode.toDataURL(authenticator(secret, email).toString(), {
            width: 240,
            margin: 2,
          }),
        }
      : {}),
  };
}
export async function completeChallenge(token: string, code: string) {
  const tokenHash = digest(token);
  const claimed = await prisma.adminChallenge.updateMany({
    where: {
      tokenHash,
      consumedAt: null,
      attempts: { lt: 5 },
      expiresAt: { gt: new Date() },
    },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) throw adminError();
  return prisma.$transaction(async (tx) => {
    const initial = await tx.adminChallenge.findUniqueOrThrow({
      where: { tokenHash },
    });
    // Serialize enrollment, challenge consumption, and recovery-code use per administrator.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${initial.userId} FOR UPDATE`;
    const challenge = await tx.adminChallenge.findUniqueOrThrow({
      where: { tokenHash },
    });
    if (challenge.consumedAt || challenge.expiresAt <= new Date())
      throw adminError();
    const credential = await tx.adminCredential.findUnique({
      where: { userId: challenge.userId },
    });
    if ((credential?.version ?? null) !== challenge.credentialVersion)
      throw adminError();
    const user = await tx.user.findUnique({
      where: { id: challenge.userId },
      include: accessInclude,
    });
    if (
      !user ||
      user.role.code !== "SUPER_ADMIN" ||
      digest(user.passwordHash) !== challenge.passwordVersion ||
      user.status !== "ACTIVE" ||
      !user.emailVerifiedAt
    )
      throw adminError();
    let codes: string[] | undefined;
    let usedRecoveryCode = false;
    if (challenge.purpose === "ENROLL" || challenge.purpose === "REPLACE") {
      if (!challenge.encryptedSecret) throw adminError();
      const step = verifiedStep(decryptSecret(challenge.encryptedSecret), code);
      if (step === null) throw adminError();
      const recovery = recoveryCodes();
      codes = recovery.codes;
      const data = {
        encryptedSecret: challenge.encryptedSecret,
        lastUsedStep: step,
        recoveryHashes: recovery.hashes,
      };
      await tx.adminCredential.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...data },
        update: { ...data, version: { increment: 1 } },
      });
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.adminChallenge.updateMany({
        where: { userId: user.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    } else {
      if (!credential) throw adminError();
      const hash = digest(code);
      if (credential.recoveryHashes.includes(hash)) {
        usedRecoveryCode = true;
        await tx.adminCredential.update({
          where: { userId: user.id },
          data: {
            recoveryHashes: credential.recoveryHashes.filter(
              (value) => value !== hash,
            ),
          },
        });
      } else {
        const step = verifiedStep(
          decryptSecret(credential.encryptedSecret),
          code,
        );
        if (step === null || step <= credential.lastUsedStep)
          throw adminError();
        await tx.adminCredential.update({
          where: { userId: user.id },
          data: { lastUsedStep: step },
        });
      }
    }
    await tx.adminChallenge.update({
      where: { tokenHash },
      data: { consumedAt: new Date() },
    });
    await tx.adminAuthEvent.create({
      data: {
        userId: user.id,
        action:
          challenge.purpose === "LOGIN"
            ? "LOGIN_SUCCEEDED"
            : "MFA_" + challenge.purpose,
      },
    });
    const context = toAuthContext(user);
    const token = await createSession(
      context,
      true,
      !usedRecoveryCode,
      tx,
      challenge.createdAt,
    );
    return { userId: user.id, codes, usedRecoveryCode, context, token };
  });
}
export async function checkAdmin(userId: string) {
  const user = await findUserById(userId);
  if (
    !user ||
    user.role.code !== "SUPER_ADMIN" ||
    !accountIsActive(user) ||
    !user.emailVerifiedAt
  )
    throw adminError();
  return user;
}
export async function reauthenticateAdmin(
  userId: string,
  sessionId: string,
  password: string,
  code: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      include: accessInclude,
    });
    const session = await tx.session.findFirst({
      where: {
        id: sessionId,
        userId,
        realm: "ADMIN",
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastSeenAt: { gt: new Date(Date.now() - 900000) },
      },
    });
    const credential = await tx.adminCredential.findUnique({
      where: { userId },
    });
    if (
      !user ||
      !session ||
      !credential ||
      user.role.code !== "SUPER_ADMIN" ||
      !user.emailVerifiedAt ||
      !accountIsActive(user) ||
      !(await verifyPassword(password, user.passwordHash))
    )
      throw adminError();
    const step = verifiedStep(decryptSecret(credential.encryptedSecret), code);
    if (step === null || step <= credential.lastUsedStep) throw adminError();
    await tx.adminCredential.update({
      where: { userId },
      data: { lastUsedStep: step },
    });
    await tx.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    await tx.adminAuthEvent.create({
      data: { userId, action: "REAUTH_SUCCEEDED" },
    });
    return createSession(toAuthContext(user), true, true, tx);
  });
}
