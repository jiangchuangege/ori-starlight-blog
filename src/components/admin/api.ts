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
  if (!payload) throw new ApiError("服务器返回了无法识别的响应", response.status);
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

export async function uploadFile<T>(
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
        reject(new ApiError("服务器返回了无法识别的响应", xhr.status));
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
