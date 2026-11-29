"use client";

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
  pagination?: Pagination;
}

export class ApiError extends Error {
  status: number;
  code?: number;

  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function notifyUnauthorized() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("admin:unauthorized"));
  if (window.location.pathname !== "/admin/login") {
    const next = `${window.location.pathname}${window.location.search}`;
    window.setTimeout(() => {
      window.location.replace(`/admin/login?next=${encodeURIComponent(next)}&reason=expired`);
    }, 900);
  }
}

function headersFor(body?: BodyInit | null, headers?: HeadersInit): Headers {
  const result = new Headers(headers);
  if (body && !(body instanceof FormData) && !result.has("Content-Type")) {
    result.set("Content-Type", "application/json");
  }
  result.set("Accept", "application/json");
  return result;
}

async function parseResponse<T>(response: Response): Promise<ApiEnvelope<T>> {
  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (response.status === 401) notifyUnauthorized();
  if (!payload) throw new ApiError(`服务器返回了无法识别的响应（HTTP ${response.status}）`, response.status);
  const codeOK = payload.code === undefined || payload.code === 0 || (payload.code >= 200 && payload.code < 300);
  if (!response.ok || !codeOK) {
    throw new ApiError(payload.message || `请求失败（${response.status}）`, response.status, payload.code);
  }
  return payload;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<ApiEnvelope<T>> {
  const url = path.startsWith("/api/") ? path : `/api/v1${path.startsWith("/") ? path : `/${path}`}`;
  const response = await fetch(url, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: headersFor(options.body, options.headers),
  });
  return parseResponse<T>(response);
}

// The function runtime caps each request body at ~10 MB. Larger files are
// uploaded directly to object storage with a presigned PUT URL so the bytes
// never pass through the server; smaller files keep the classic multipart path
// (which also runs server-side image processing). Leave headroom for the
// multipart framing overhead that tips a ~10 MB file over the cap.
const MULTIPART_SAFE_BYTES = 9 * 1024 * 1024;

function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Browser-side SHA-256, streaming (does not load the whole file into memory).
// Used only for duplicate detection; failures are non-fatal.
async function sha256Hex(file: File): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
      return bufferToHex(await crypto.subtle.digest("SHA-256", file as unknown as BufferSource));
    }
  } catch {
    /* ignore — dedupe is optional */
  }
  return "";
}

function responseSnippet(xhr: XMLHttpRequest): string {
  try {
    const text = xhr.responseText || "";
    return text.length > 120 ? `${text.slice(0, 120)}…` : text;
  } catch {
    return "";
  }
}

async function directUploadMedia<T>(
  file: File,
  onProgress?: (percent: number) => void,
  extra?: Record<string, string>,
): Promise<T> {
  onProgress?.(5);
  const checksum = await sha256Hex(file);
  onProgress?.(12);

  const presign = await api<{ direct: boolean; uploadUrl?: string; key?: string; url?: string; mimeType?: string }>("/media/presign", {
    method: "POST",
    body: JSON.stringify({ fileName: file.name, mimeType: file.type, size: file.size }),
  });
  if (!presign.data.direct || !presign.data.uploadUrl || !presign.data.key) {
    return uploadViaMultipart<T>(file, onProgress, "/media", extra);
  }
  const mimeType = presign.data.mimeType || file.type;
  onProgress?.(18);

  const putSucceeded = await new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", presign.data.uploadUrl!);
    xhr.setRequestHeader("Content-Type", mimeType);
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress?.(Math.min(92, 18 + Math.round((event.loaded / event.total) * 72)));
    });
    xhr.addEventListener("load", () => resolve(xhr.status >= 200 && xhr.status < 300));
    xhr.addEventListener("error", () => resolve(false));
    xhr.addEventListener("abort", () => resolve(false));
    xhr.send(file);
  });
  if (!putSucceeded) {
    throw new ApiError("直传存储失败：请检查网络，或确认对象存储已配置允许本站的 CORS 跨域规则", 0);
  }
  onProgress?.(95);

  const complete = await api<T>("/media/complete", {
    method: "POST",
    body: JSON.stringify({
      key: presign.data.key,
      originalName: file.name,
      mimeType,
      size: file.size,
      checksum: checksum || undefined,
      groupName: extra?.groupName,
    }),
  });
  onProgress?.(100);
  return complete.data;
}

async function uploadViaMultipart<T>(
  file: File,
  onProgress?: (percent: number) => void,
  endpoint = "/media",
  extra?: Record<string, string>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = endpoint.startsWith("/api/") ? endpoint : `/api/v1${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener("error", () => reject(new ApiError("网络连接失败，请稍后重试", 0)));
    xhr.addEventListener("abort", () => reject(new ApiError("上传已取消", 0)));
    xhr.addEventListener("load", () => {
      let payload: ApiEnvelope<T> | null = null;
      try {
        payload = JSON.parse(xhr.responseText) as ApiEnvelope<T>;
      } catch {
        console.warn("[upload] non-JSON response", xhr.status, responseSnippet(xhr));
        reject(new ApiError(`服务器返回了无法识别的响应（HTTP ${xhr.status}）`, xhr.status));
        return;
      }
      if (xhr.status === 401) notifyUnauthorized();
      const codeOK = payload.code === 0 || (payload.code >= 200 && payload.code < 300);
      if (xhr.status < 200 || xhr.status >= 300 || !codeOK) {
        reject(new ApiError(payload.message || "上传失败", xhr.status, payload.code));
        return;
      }
      onProgress?.(100);
      resolve(payload.data);
    });
    const form = new FormData();
    form.append("file", file);
    Object.entries(extra || {}).forEach(([key, value]) => form.append(key, value));
    xhr.send(form);
  });
}

export async function uploadFile<T>(
  file: File,
  onProgress?: (percent: number) => void,
  endpoint = "/media",
  extra?: Record<string, string>,
): Promise<T> {
  const isMedia = endpoint === "/media" || endpoint === "/api/v1/media";
  if (isMedia && file.size > MULTIPART_SAFE_BYTES) {
    return directUploadMedia<T>(file, onProgress, extra);
  }
  return uploadViaMultipart<T>(file, onProgress, endpoint, extra);
}

export function queryString(values: Record<string, string | number | boolean | undefined | null>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  });
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function normalizeList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    for (const key of ["items", "list", "records", "rows"]) {
      if (Array.isArray(record[key])) return record[key] as T[];
    }
  }
  return [];
}
