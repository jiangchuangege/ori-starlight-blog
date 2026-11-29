import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, realpath, stat, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ApiError } from "./api";

export type StoredUpload = { key: string; filename: string; originalName: string; mimeType: string; size: number; url: string; type: "image" | "audio" | "video" | "attachment"; checksum: string; width?: number; height?: number; variants?: string };
export type ImageProcessingOptions = { maxWidth?: number; format?: "original" | "webp" | "avif"; keepOriginal?: boolean; watermark?: { text: string; position: string; opacity: number } | null };

const mimeExtensions: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/gif": ["gif"], "image/webp": ["webp"], "image/avif": ["avif"],
  "audio/mpeg": ["mp3"], "audio/mp3": ["mp3"], "audio/ogg": ["ogg"], "audio/wav": ["wav"], "audio/x-wav": ["wav"], "audio/mp4": ["m4a", "mp4"], "audio/webm": ["webm"],
  "video/mp4": ["mp4"], "video/webm": ["webm"], "video/ogg": ["ogv"],
  "application/pdf": ["pdf"], "application/zip": ["zip"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "text/plain": ["txt", "md", "markdown", "csv", "srt", "vtt"], "text/markdown": ["md", "markdown"], "text/csv": ["csv"],
};
const canonicalMime: Record<string, string> = { "audio/mp3": "audio/mpeg", "audio/x-wav": "audio/wav" };

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}
function ascii(bytes: Uint8Array, start: number, end: number) {
  return Buffer.from(bytes.slice(start, end)).toString("ascii");
}

export function matchesMagic(bytes: Uint8Array, mimeType: string): boolean {
  const mime = canonicalMime[mimeType] || mimeType;
  if (mime === "image/jpeg") return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
  if (mime === "image/png") return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (mime === "image/gif") return ["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6));
  if (mime === "image/webp") return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP";
  if (mime === "image/avif") return ascii(bytes, 4, 12).includes("ftyp") && ["avif", "avis"].includes(ascii(bytes, 8, 12));
  if (mime === "audio/mpeg") return ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (mime === "audio/ogg" || mime === "video/ogg") return ascii(bytes, 0, 4) === "OggS";
  if (mime === "audio/wav") return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WAVE";
  if (mime === "audio/mp4" || mime === "video/mp4") return ascii(bytes, 4, 8) === "ftyp";
  if (mime === "audio/webm" || mime === "video/webm") return startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
  if (mime === "application/pdf") return ascii(bytes, 0, 4) === "%PDF";
  if (mime === "application/zip" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]);
  if (["text/plain", "text/markdown", "text/csv"].includes(mime)) return !bytes.slice(0, Math.min(bytes.length, 4096)).includes(0) && Buffer.from(bytes).toString("utf8").length > 0;
  return false;
}

export function getUploadRoot(): string {
  if (process.env.UPLOAD_DIR) return path.resolve(process.env.UPLOAD_DIR);
  return process.env.NODE_ENV === "production" ? path.join(os.tmpdir(), "ori-uploads") : path.join(process.cwd(), "public", "uploads");
}

export function isLocalStorage() {
  return (process.env.STORAGE_DRIVER || "local").toLowerCase() !== "s3";
}

function safeKey(key: string) {
  const normalized = key.replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || normalized.includes("\0") || normalized.split("/").some((part) => !part || part === "." || part === ".." || !/^[\w.-]+$/u.test(part))) throw new ApiError(400, "文件路径不安全");
  return normalized;
}

export function localPathFor(key: string): string {
  const root = getUploadRoot();
  const destination = path.resolve(root, ...safeKey(key).split("/"));
  if (destination !== root && !destination.startsWith(`${root}${path.sep}`)) throw new ApiError(400, "文件路径不安全");
  return destination;
}

export async function resolveExistingLocalFile(key: string) {
  const root = getUploadRoot();
  const filename = localPathFor(key);
  const [realRoot, realFile] = await Promise.all([realpath(root), realpath(filename)]);
  if (realFile !== realRoot && !realFile.startsWith(`${realRoot}${path.sep}`)) throw new ApiError(403, "禁止访问此文件");
  return realFile;
}

export function validateUploadMeta(fileName: string, mimeType: string, size: number): { extension: string; mimeType: string; type: StoredUpload["type"] } {
  if (!size) throw new ApiError(400, "不能上传空文件");
  const normalized = canonicalMime[mimeType.toLowerCase()] || mimeType.toLowerCase();
  const extensions = mimeExtensions[normalized];
  if (!extensions) throw new ApiError(415, "不支持此文件类型；为安全起见不允许上传 SVG");
  const extension = path.extname(fileName).slice(1).toLowerCase();
  if (!extension || !extensions.includes(extension)) throw new ApiError(415, "文件扩展名与 MIME 类型不匹配");
  const type = normalized.startsWith("image/") ? "image" : normalized.startsWith("audio/") ? "audio" : normalized.startsWith("video/") ? "video" : "attachment";
  const configured = Number(process.env[`MAX_${type.toUpperCase()}_MB`] || (type === "image" ? 10 : type === "audio" ? 50 : type === "video" ? 200 : 20));
  if (size > configured * 1024 * 1024) throw new ApiError(413, `文件不能超过 ${configured}MB`);
  return { extension, mimeType: normalized, type };
}

export async function validateUpload(file: File): Promise<{ bytes: Uint8Array; extension: string; mimeType: string; type: StoredUpload["type"] }> {
  const meta = validateUploadMeta(file.name, file.type, file.size);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength !== file.size || !matchesMagic(bytes, meta.mimeType)) throw new ApiError(415, "文件内容与声明的类型不一致");
  return { bytes, extension: meta.extension, mimeType: meta.mimeType, type: meta.type };
}

function s3Config() {
  const bucket = process.env.S3_BUCKET;
  const region = process.env.S3_REGION;
  if (!bucket || !region) throw new ApiError(500, "S3 存储尚未配置");
  return { bucket, region };
}

// Some S3-compatible providers (COS, OSS) reject path-style addressing, so the
// style must be configurable instead of being implied by a custom endpoint.
function pathStyleEnabled(): boolean {
  const explicit = process.env.S3_FORCE_PATH_STYLE;
  if (explicit === "true") return true;
  if (explicit === "false") return false;
  return Boolean(process.env.S3_ENDPOINT);
}

// Single client factory: never construct S3Client anywhere else in this module.
async function createS3Client() {
  const { S3Client } = await import("@aws-sdk/client-s3");
  const { region } = s3Config();
  return new S3Client({
    region,
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: pathStyleEnabled(),
    credentials: process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
      ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
      : undefined,
  });
}

function storageKeyFor(filename: string): string {
  const now = new Date();
  return safeKey(`${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${filename}`);
}

export function publicUrlForKey(key: string): string {
  if (isLocalStorage()) return `/api/files/${key.split("/").map(encodeURIComponent).join("/")}`;
  const { bucket, region } = s3Config();
  const publicBase = process.env.S3_PUBLIC_URL?.replace(/\/$/, "") || `https://${bucket}.s3.${region}.amazonaws.com`;
  return `${publicBase}/${key}`;
}

export async function storeUpload(file: File, imageOptions?: ImageProcessingOptions): Promise<StoredUpload> {
  const validated = await validateUpload(file);
  let { bytes, extension, mimeType } = validated;
  const { type } = validated;
  const originalBytes = bytes;
  const originalExtension = extension;
  const originalMime = mimeType;
  let width: number | undefined;
  let height: number | undefined;
  let processingFailed = false;
  if (type === "image" && imageOptions && mimeType !== "image/gif") {
    try {
      const sharp = (await import("sharp")).default;
      let pipeline = sharp(Buffer.from(bytes)).rotate();
      const metadata = await pipeline.metadata();
      pipeline = pipeline.resize({ width: Math.max(64, Math.min(8000, imageOptions.maxWidth || 2400)), withoutEnlargement: true });
      if (imageOptions.watermark?.text.trim()) {
        const text = imageOptions.watermark.text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] || "");
        const canvasWidth = Math.min(2000, metadata.width || 1200);
        const canvasHeight = Math.min(2000, metadata.height || 800);
        const fontSize = Math.max(16, Math.round(canvasWidth / 35));
        const svg = `<svg width="${canvasWidth}" height="${canvasHeight}" xmlns="http://www.w3.org/2000/svg"><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="${fontSize}" fill="white" fill-opacity="${Math.max(0.05, Math.min(1, imageOptions.watermark.opacity))}" stroke="black" stroke-opacity="0.25" stroke-width="1">${text}</text></svg>`;
        const gravity = ({ "north-west": "northwest", "north-east": "northeast", "south-west": "southwest", center: "centre" } as Record<string, string>)[imageOptions.watermark.position] || "southeast";
        pipeline = pipeline.composite([{ input: Buffer.from(svg), gravity: gravity as "southeast" }]);
      }
      if (imageOptions.format === "webp") { pipeline = pipeline.webp({ quality: 82 }); extension = "webp"; mimeType = "image/webp"; }
      else if (imageOptions.format === "avif") { pipeline = pipeline.avif({ quality: 55 }); extension = "avif"; mimeType = "image/avif"; }
      const output = await pipeline.toBuffer({ resolveWithObject: true });
      bytes = output.data;
      width = output.info.width; height = output.info.height;
    } catch {
      bytes = originalBytes; extension = originalExtension; mimeType = originalMime; processingFailed = true;
    }
  }
  const filename = `${randomBytes(18).toString("hex")}.${extension}`;
  const key = storageKeyFor(filename);
  const originalName = path.basename(file.name).replace(/[\u0000-\u001f]/g, "").slice(0, 180) || filename;
  const checksum = createHash("sha256").update(bytes).digest("hex");
  let s3: { client: import("@aws-sdk/client-s3").S3Client; bucket: string } | null = null;
  if (!isLocalStorage()) {
    const { bucket } = s3Config();
    s3 = { bucket, client: await createS3Client() };
  }
  const put = async (targetKey: string, body: Uint8Array, contentType: string, contentChecksum: string) => {
    if (!s3) {
      const destination = localPathFor(targetKey);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, body, { flag: "wx" });
      return `/api/files/${targetKey.split("/").map(encodeURIComponent).join("/")}`;
    }
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await s3.client.send(new PutObjectCommand({ Bucket: s3.bucket, Key: targetKey, Body: body, ContentType: contentType, ContentDisposition: `${type === "attachment" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(originalName)}`, Metadata: { checksum: contentChecksum } }));
    return publicUrlForKey(targetKey);
  };
  const url = await put(key, bytes, mimeType, checksum);
  let originalUrl: string | undefined;
  const changed = bytes.byteLength !== originalBytes.byteLength || extension !== originalExtension || checksum !== createHash("sha256").update(originalBytes).digest("hex");
  if (changed && imageOptions?.keepOriginal) {
    const originalKey = safeKey(key.replace(/\.[^.]+$/, `-original.${originalExtension}`));
    originalUrl = await put(originalKey, originalBytes, originalMime, createHash("sha256").update(originalBytes).digest("hex"));
  }
  const variants = JSON.stringify({ ...(originalUrl ? { original: originalUrl } : {}), ...(width ? { width, height } : {}), ...(processingFailed ? { processing: "original-fallback" } : {}) });
  return { key, filename, originalName, mimeType, size: bytes.byteLength, url, type, checksum, width, height, variants };
}

// Direct (browser-to-storage) upload: issue a presigned PUT URL so large files
// never pass through the function runtime (which caps request bodies). The
// browser PUTs the file directly, then calls /media/complete to register it.
export async function createPresignedUpload(
  fileName: string,
  mimeType: string,
  size: number,
  expiresIn = 900,
): Promise<{ uploadUrl: string; key: string; url: string; filename: string; extension: string; mimeType: string; type: StoredUpload["type"] } | null> {
  if (isLocalStorage()) return null;
  const meta = validateUploadMeta(fileName, mimeType, size);
  const { bucket } = s3Config();
  const filename = `${randomBytes(18).toString("hex")}.${meta.extension}`;
  const key = storageKeyFor(filename);
  const url = publicUrlForKey(key);
  const [{ PutObjectCommand }, { getSignedUrl }] = await Promise.all([import("@aws-sdk/client-s3"), import("@aws-sdk/s3-request-presigner")]);
  const client = await createS3Client();
  // Only Content-Type is signed; the browser must send the exact same value.
  // Payload is unsigned (UNSIGNED-PAYLOAD) so the browser can stream the body.
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: meta.mimeType });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: Math.max(60, Math.min(3600, Math.floor(expiresIn))) });
  return { uploadUrl, key, url, filename, extension: meta.extension, mimeType: meta.mimeType, type: meta.type };
}

export async function verifyUploadedObject(key: string, expectedSize?: number): Promise<{ size: number; contentType: string }> {
  const safe = safeKey(key);
  if (isLocalStorage()) {
    const info = await stat(localPathFor(safe)).catch(() => { throw new ApiError(404, "上传文件不存在，请重新上传"); });
    if (expectedSize && info.size !== expectedSize) throw new ApiError(409, "上传文件大小不匹配，请重新上传");
    return { size: info.size, contentType: "" };
  }
  const { bucket } = s3Config();
  const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await createS3Client();
  let head;
  try {
    head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: safe }));
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (status === 404) throw new ApiError(404, "上传文件不存在，请重新上传");
    throw error;
  }
  const size = Number(head.ContentLength) || 0;
  if (expectedSize && size !== expectedSize) throw new ApiError(409, "上传文件大小不匹配，请重新上传");
  return { size, contentType: head.ContentType || "" };
}

export async function deleteStoredUpload(url: string) {
  if (isLocalStorage()) {
    if (!url.startsWith("/api/files/")) return;
    const key = url.slice("/api/files/".length).split("/").map(decodeURIComponent).join("/");
    try { await unlink(localPathFor(key)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    return;
  }
  const { bucket } = s3Config();
  const base = process.env.S3_PUBLIC_URL?.replace(/\/$/, "") || `https://${bucket}.s3.${s3Config().region}.amazonaws.com`;
  if (!url.startsWith(`${base}/`)) return;
  const key = safeKey(url.slice(base.length + 1).split("/").map(decodeURIComponent).join("/"));
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const client = await createS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function createSignedUploadUrl(url: string, originalName: string, expiresIn = 120) {
  if (isLocalStorage()) return null;
  const { bucket } = s3Config();
  const base = process.env.S3_PUBLIC_URL?.replace(/\/$/, "") || `https://${bucket}.s3.${s3Config().region}.amazonaws.com`;
  if (!url.startsWith(`${base}/`)) return null;
  const key = safeKey(url.slice(base.length + 1).split("/").map(decodeURIComponent).join("/"));
  const [{ GetObjectCommand }, { getSignedUrl }] = await Promise.all([import("@aws-sdk/client-s3"), import("@aws-sdk/s3-request-presigner")]);
  const client = await createS3Client();
  const filename = originalName.replace(/[\r\n"]/g, "_").slice(0, 180) || "attachment";
  const command = new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}` });
  return getSignedUrl(client, command, { expiresIn: Math.max(1, Math.min(600, Math.floor(expiresIn))) });
}

export async function readLocalUpload(key: string) {
  const filename = await resolveExistingLocalFile(key);
  const bytes = await readFile(filename);
  const extension = path.extname(filename).toLowerCase();
  const types: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm", ".ogv": "video/ogg", ".pdf": "application/pdf", ".zip": "application/zip", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".txt": "text/plain", ".md": "text/markdown", ".markdown": "text/markdown", ".csv": "text/csv", ".srt": "text/plain", ".vtt": "text/vtt" };
  const contentType = types[extension];
  if (!contentType) throw new ApiError(415, "不支持读取此文件类型");
  return { bytes, contentType };
}
