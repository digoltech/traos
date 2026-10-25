import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { TOTP, Secret } from "otpauth";
import { environment } from "../config/env.js";
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function key() {
  if (!environment.ADMIN_MFA_ENCRYPTION_KEY)
    throw Object.assign(new Error("Admin security is not configured"), {
      statusCode: 503,
    });
  return Buffer.from(environment.ADMIN_MFA_ENCRYPTION_KEY, "hex");
}
export function encryptSecret(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from("travelos-admin-mfa-v1"));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body]
    .map((part) => part.toString("base64url"))
    .join(".");
}
export function decryptSecret(value: string) {
  const [iv, tag, body] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64url"));
  if (!iv || !tag || !body) throw new Error("Invalid MFA credential");
  const cipher = createDecipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from("travelos-admin-mfa-v1"));
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8");
}
export const newSecret = () => new Secret({ size: 20 }).base32;
export const authenticator = (secret: string, email = "Super admin") =>
  new TOTP({
    issuer: "Digol TravelOS Admin",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
export function verifiedStep(
  secret: string,
  token: string,
  timestamp = Date.now(),
) {
  if (!/^\d{6}$/.test(token)) return null;
  const delta = authenticator(secret).validate({ token, timestamp, window: 1 });
  return delta === null ? null : BigInt(Math.floor(timestamp / 30000) + delta);
}
export function recoveryCodes() {
  const codes = Array.from({ length: 10 }, () =>
    randomBytes(16).toString("hex"),
  );
  return { codes, hashes: codes.map(digest) };
}
