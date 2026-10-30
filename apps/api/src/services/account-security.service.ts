import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
} from "node:crypto";
import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";
import { prisma } from "../config/prisma.js";
import { environment } from "../config/env.js";
import {
  accountIsActive,
  createSession,
  findUserById,
  toAuthContext,
  toSafeUser,
  verifyPassword,
} from "./auth.service.js";
import { sendEmail } from "./email.service.js";

type Purpose =
  | "EMAIL_CHANGE"
  | "PASSWORD_CHANGE"
  | "MFA_EMAIL"
  | "MFA_AUTHENTICATOR"
  | "MFA_DISABLE"
  | "LOGIN";
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const fail = (message = "Code is invalid or expired"): never => {
  throw Object.assign(new Error(message), {
    statusCode: 400,
    code: "INVALID_CHALLENGE",
  });
};
const key = createHash("sha256")
  .update(environment.ADMIN_MFA_ENCRYPTION_KEY ?? environment.JWT_SECRET)
  .update("account-mfa-v1")
  .digest();
function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("Traos-account-mfa-v1"));
  const body = Buffer.concat([cipher.update(value), cipher.final()]);
  return [iv, cipher.getAuthTag(), body]
    .map((part) => part.toString("base64url"))
    .join(".");
}
function decrypt(value: string) {
  const [iv, tag, body] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !body) fail();
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from("Traos-account-mfa-v1"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString();
}
function totp(secret: string, email: string) {
  return new TOTP({
    issuer: "Traos by DigolTech",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}
async function challenge(
  userId: string,
  purpose: Purpose,
  options: { email?: string; secret?: string; sendTo?: string } = {},
) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { passwordHash: true, email: true },
  });
  const token = randomBytes(32).toString("hex");
  const code = options.sendTo ? String(randomInt(100000, 1000000)) : null;
  await prisma.accountSecurityChallenge.updateMany({
    where: { userId, purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  const record = await prisma.accountSecurityChallenge.create({
    data: {
      userId,
      purpose,
      tokenHash: digest(token),
      codeHash: code
        ? await Bun.password.hash(code, { algorithm: "argon2id" })
        : null,
      encryptedSecret: options.secret ? encrypt(options.secret) : null,
      pendingEmail: options.email,
      passwordVersion: digest(user.passwordHash),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  if (code && options.sendTo) {
    try {
      await sendEmail({
        purpose: "auth",
        sensitive: true,
        to: options.sendTo,
        subject: "Your Traos security code",
        text: `Your Traos security code is ${code}. It expires in 10 minutes. Never share this code.`,
      });
    } catch (error) {
      await prisma.accountSecurityChallenge.delete({
        where: { id: record.id },
      });
      throw error;
    }
  }
  return {
    token,
    ...(options.secret
      ? {
          secret: options.secret,
          qr: await QRCode.toDataURL(
            totp(options.secret, user.email).toString(),
            { width: 240, margin: 2 },
          ),
        }
      : {}),
  };
}
async function claim(
  token: string,
  purpose: Purpose,
  code: string,
  userId?: string,
) {
  if (
    !/^\d{6}$/.test(code) &&
    !(
      (purpose === "LOGIN" || purpose === "MFA_DISABLE") &&
      /^[a-f0-9]{32}$/.test(code)
    )
  )
    fail();
  const tokenHash = digest(token);
  const updated = await prisma.accountSecurityChallenge.updateMany({
    where: {
      tokenHash,
      purpose,
      ...(userId ? { userId } : {}),
      consumedAt: null,
      expiresAt: { gt: new Date() },
      attempts: { lt: 5 },
    },
    data: { attempts: { increment: 1 } },
  });
  if (updated.count !== 1) fail();
  const record = await prisma.accountSecurityChallenge.findUniqueOrThrow({
    where: { tokenHash },
    include: { user: true },
  });
  if (
    digest(record.user.passwordHash) !== record.passwordVersion ||
    record.user.status !== "ACTIVE"
  )
    fail();
  if (record.codeHash && !(await Bun.password.verify(code, record.codeHash)))
    fail();
  if (!record.codeHash) {
    const mfa = await prisma.accountMfa.findUnique({
      where: { userId: record.userId },
    });
    const recoveryHash = digest(code);
    if (
      /^[a-f0-9]{32}$/.test(code) &&
      mfa?.recoveryHashes.includes(recoveryHash)
    )
      return { record, step: null, recoveryHash };
    const encrypted =
      record.encryptedSecret ??
      (await prisma.accountMfa.findUnique({ where: { userId: record.userId } }))
        ?.encryptedSecret;
    if (!encrypted) fail();
    const delta = totp(decrypt(encrypted!), record.user.email).validate({
      token: code,
      window: 1,
    });
    if (delta === null) fail();
    const step = BigInt(Math.floor(Date.now() / 30000) + delta!);
    if (
      mfa?.lastUsedStep !== null &&
      mfa?.lastUsedStep !== undefined &&
      step <= mfa.lastUsedStep
    )
      fail();
    return { record, step, recoveryHash: null };
  }
  return { record, step: null, recoveryHash: null };
}
async function checkPassword(userId: string, password: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!(await verifyPassword(password, user.passwordHash)))
    fail("Current password is incorrect");
  return user;
}
export async function securityStatus(userId: string) {
  const mfa = await prisma.accountMfa.findUnique({
    where: { userId },
    select: { method: true },
  });
  return { method: mfa?.method ?? null };
}
export async function startEmailChange(
  userId: string,
  email: string,
  password: string,
) {
  const user = await checkPassword(userId, password);
  const normalized = email.trim().toLowerCase();
  if (normalized === user.email) fail("Enter a different email address");
  if (
    await prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true },
    })
  )
    fail("This email address is already in use");
  return challenge(userId, "EMAIL_CHANGE", {
    email: normalized,
    sendTo: normalized,
  });
}
export async function finishEmailChange(
  userId: string,
  token: string,
  code: string,
) {
  const { record } = await claim(token, "EMAIL_CHANGE", code, userId);
  if (!record.pendingEmail) fail();
  await prisma.$transaction(async (tx) => {
    const used = await tx.accountSecurityChallenge.updateMany({
      where: { id: record.id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) fail();
    await tx.user.update({
      where: { id: userId },
      data: { email: record.pendingEmail!, emailVerifiedAt: new Date() },
    });
    await tx.emailVerificationToken.deleteMany({
      where: { userId, usedAt: null },
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
export async function startPasswordChange(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return challenge(userId, "PASSWORD_CHANGE", { sendTo: user.email });
}
export async function finishPasswordChange(
  userId: string,
  token: string,
  code: string,
  password: string,
) {
  const { record } = await claim(token, "PASSWORD_CHANGE", code, userId);
  if (await verifyPassword(password, record.user.passwordHash))
    fail("Choose a new password");
  const hash = await Bun.password.hash(password, { algorithm: "argon2id" });
  await prisma.$transaction(async (tx) => {
    const used = await tx.accountSecurityChallenge.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) fail();
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash: hash },
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
export async function startMfa(
  userId: string,
  password: string,
  method: "EMAIL" | "AUTHENTICATOR",
) {
  const user = await checkPassword(userId, password);
  if (await prisma.accountMfa.findUnique({ where: { userId } }))
    fail("Two-factor authentication is already enabled");
  return method === "EMAIL"
    ? challenge(userId, "MFA_EMAIL", { sendTo: user.email })
    : challenge(userId, "MFA_AUTHENTICATOR", {
        secret: new Secret({ size: 20 }).base32,
      });
}
export async function finishMfa(
  userId: string,
  token: string,
  code: string,
  method: "EMAIL" | "AUTHENTICATOR",
) {
  const { record, step } = await claim(
    token,
    method === "EMAIL" ? "MFA_EMAIL" : "MFA_AUTHENTICATOR",
    code,
    userId,
  );
  const recoveryCodes =
    method === "AUTHENTICATOR"
      ? Array.from({ length: 8 }, () => randomBytes(16).toString("hex"))
      : [];
  await prisma.$transaction(async (tx) => {
    const used = await tx.accountSecurityChallenge.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) fail();
    await tx.accountMfa.create({
      data: {
        userId,
        method,
        encryptedSecret:
          method === "AUTHENTICATOR" ? record.encryptedSecret : null,
        lastUsedStep: step,
        recoveryHashes: recoveryCodes.map(digest),
      },
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  return { recoveryCodes };
}
export async function startDisableMfa(userId: string, password: string) {
  const user = await checkPassword(userId, password);
  const mfa = await prisma.accountMfa.findUnique({ where: { userId } });
  if (!mfa) fail("Two-factor authentication is not enabled");
  return challenge(
    userId,
    "MFA_DISABLE",
    mfa!.method === "EMAIL" ? { sendTo: user.email } : {},
  );
}
export async function finishDisableMfa(
  userId: string,
  token: string,
  code: string,
) {
  const { record, step, recoveryHash } = await claim(
    token,
    "MFA_DISABLE",
    code,
    userId,
  );
  await prisma.$transaction(async (tx) => {
    const used = await tx.accountSecurityChallenge.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) fail();
    if (step !== null || recoveryHash) {
      const mfa = await tx.accountMfa.findUnique({ where: { userId } });
      if (
        !mfa ||
        (step !== null &&
          mfa.lastUsedStep !== null &&
          step <= mfa.lastUsedStep) ||
        (recoveryHash && !mfa.recoveryHashes.includes(recoveryHash))
      )
        fail();
    }
    await tx.accountMfa.delete({ where: { userId } });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
export async function startLoginMfa(userId: string) {
  const mfa = await prisma.accountMfa.findUnique({ where: { userId } });
  if (!mfa) return null;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return {
    method: mfa.method,
    ...(await challenge(
      userId,
      "LOGIN",
      mfa.method === "EMAIL" ? { sendTo: user.email } : {},
    )),
  };
}
export async function finishLoginMfa(token: string, code: string) {
  const { record, step, recoveryHash } = await claim(token, "LOGIN", code);
  const user = await findUserById(record.userId);
  if (!user || !accountIsActive(user) || user.role.code === "SUPER_ADMIN")
    fail();
  const mfa = await prisma.accountMfa.findUnique({
    where: { userId: user!.id },
  });
  if (
    !mfa ||
    (mfa.method === "AUTHENTICATOR") !==
      (step !== null || recoveryHash !== null)
  )
    fail();
  await prisma.$transaction(async (tx) => {
    const used = await tx.accountSecurityChallenge.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (used.count !== 1) fail();
    if (step !== null) {
      const update = await tx.accountMfa.updateMany({
        where: {
          userId: user!.id,
          OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }],
        },
        data: { lastUsedStep: step },
      });
      if (update.count !== 1) fail();
    }
    if (recoveryHash) {
      const credential = await tx.accountMfa.findUniqueOrThrow({
        where: { userId: user!.id },
      });
      if (!credential.recoveryHashes.includes(recoveryHash)) fail();
      await tx.accountMfa.update({
        where: { userId: user!.id },
        data: {
          recoveryHashes: credential.recoveryHashes.filter(
            (hash) => hash !== recoveryHash,
          ),
        },
      });
    }
  });
  const context = toAuthContext(user!);
  return {
    user: toSafeUser(context),
    token: await createSession(context, false, true, prisma, new Date(), true),
  };
}
