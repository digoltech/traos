import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { environment } from "../config/env.js";

const maxBytes = 8 * 1024 * 1024;
const storageRoot = path.resolve(environment.BUS_UPLOAD_DIR ?? path.join(process.cwd(), "uploads", "buses"));

export async function saveBusImage(contentType: string, body: unknown) {
  if (!Buffer.isBuffer(body) || body.length === 0 || body.length > maxBytes)
    throw Object.assign(new Error("Choose an image up to 8 MB."), { statusCode: 400, code: "INVALID_REQUEST" });
  const signatures: { mime: string; ext: string; matches: (buffer: Buffer) => boolean }[] = [
    { mime: "image/jpeg", ext: "jpg", matches: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { mime: "image/png", ext: "png", matches: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
    { mime: "image/webp", ext: "webp", matches: (b) => b.length >= 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  ];
  const image = signatures.find((signature) => signature.mime === contentType && signature.matches(body));
  if (!image) throw Object.assign(new Error("Only valid JPEG, PNG, and WebP images are accepted."), { statusCode: 415, code: "INVALID_REQUEST" });
  const filename = `${randomUUID()}.${image.ext}`;
  await mkdir(storageRoot, { recursive: true, mode: 0o750 });
  await writeFile(path.join(storageRoot, filename), body, { flag: "wx", mode: 0o640 });
  const base = environment.BUS_ASSET_PUBLIC_BASE_URL?.replace(/\/$/, "");
  return `${base ?? ""}/bus-assets/${filename}`;
}

export { storageRoot as busAssetStorageRoot };
