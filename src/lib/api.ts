import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";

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
  details?: unknown;
  timestamp: string;
  requestId: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = status,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type OkOptions = {
  status?: number;
  pagination?: Pagination;
  requestId?: string;
  headers?: HeadersInit;
  cache?: "public" | "private" | "none";
};

export function requestIdFor(request: Request): string {
  const supplied = request.headers.get("x-request-id");
  return supplied && /^[\w.-]{1,80}$/.test(supplied) ? supplied : crypto.randomUUID();
}

export function ok<T>(data: T, options: OkOptions = {}): NextResponse<ApiEnvelope<T>> {
  const requestId = options.requestId || crypto.randomUUID();
  const response = NextResponse.json<ApiEnvelope<T>>({
    code: 0,
    message: "success",
    data,
    ...(options.pagination ? { pagination: options.pagination } : {}),
    timestamp: new Date().toISOString(),
    requestId,
  }, { status: options.status || 200, headers: options.headers });
  response.headers.set("x-request-id", requestId);
  response.headers.set("Cache-Control", options.cache === "public"
    ? "public, max-age=30, stale-while-revalidate=120"
    : options.cache === "private" ? "private, no-store" : "no-store");
  return response;
}

export function fail(error: unknown, requestId = crypto.randomUUID()): NextResponse<ApiEnvelope<null>> {
  let status = 500;
  let code = 500;
  let message = "服务器暂时无法处理请求";
  let details: unknown;
  if (error instanceof ApiError) {
    status = error.status;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof ZodError) {
    status = 400;
    code = 400;
    message = "提交的数据不符合要求";
    details = error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      status = 409;
      code = 409;
      message = "唯一标识或名称已存在";
    } else if (error.code === "P2025") {
      status = 404;
      code = 404;
      message = "请求的记录不存在";
    } else if (error.code === "P2003") {
      status = 400;
      code = 400;
      message = "关联数据无效或仍被其他内容使用";
    }
  } else if (error instanceof SyntaxError) {
    status = 400;
    code = 400;
    message = "JSON 格式不正确";
  }
  if (status >= 500) console.error(`[${requestId}]`, error);
  const response = NextResponse.json<ApiEnvelope<null>>({
    code,
    message,
    data: null,
    ...(details === undefined ? {} : { details }),
    timestamp: new Date().toISOString(),
    requestId,
  }, { status });
  response.headers.set("x-request-id", requestId);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function handleApi(
  request: NextRequest,
  handler: (requestId: string) => Promise<NextResponse>,
): Promise<NextResponse> {
  const requestId = requestIdFor(request);
  try {
    const response = await handler(requestId);
    if (!response.headers.has("x-request-id")) response.headers.set("x-request-id", requestId);
    return response;
  } catch (error) {
    return fail(error, requestId);
  }
}

export function getPagination(searchParams: URLSearchParams, defaultPageSize = 20) {
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawSize = Number.parseInt(searchParams.get("pageSize") || String(defaultPageSize), 10);
  const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
  const pageSize = Number.isFinite(rawSize) ? Math.min(100, Math.max(1, rawSize)) : defaultPageSize;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function paginationOf(page: number, pageSize: number, total: number): Pagination {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const value = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown";
  return value.slice(0, 100);
}

export async function readJson<T = unknown>(request: Request, maxBytes = 2 * 1024 * 1024): Promise<T> {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new ApiError(413, "请求内容过大");
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) throw new ApiError(413, "请求内容过大");
  return JSON.parse(text) as T;
}

export function listData<T>(items: T[]) {
  return { items };
}
