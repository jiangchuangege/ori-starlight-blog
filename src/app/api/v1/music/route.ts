import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { getSession, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { musicSchema, parse } from "@/lib/validators";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    const user = await getSession();
    const staff = user && user.role !== "user";
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const search = (params.get("search") || "").trim().slice(0, 100);
    const where: Prisma.MusicWhereInput = { deletedAt: null };
    if (!staff) where.enabled = true;
    else if (params.get("enabled") === "true" || params.get("enabled") === "false") where.enabled = params.get("enabled") === "true";
    if (search) where.OR = [{ name: { contains: search } }, { artist: { contains: search } }, { album: { contains: search } }];
    const orderBy = params.get("sort") === "latest" ? [{ createdAt: "desc" as const }] : [{ sort: "asc" as const }, { createdAt: "asc" as const }];
    const [items, total] = await Promise.all([prisma.music.findMany({ where, orderBy, skip, take }), prisma.music.count({ where })]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: user ? "none" : "public" });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const input = parse(musicSchema, await readJson(request));
    const music = await prisma.music.create({ data: { name: input.name, artist: input.artist || "Unknown", album: input.album || "", cover: input.cover || null, src: input.src, lyrics: input.lyrics || "", sort: input.sort || 0, enabled: input.enabled ?? true } });
    await writeAudit({ action: "music.create", targetType: "Music", targetId: music.id, detail: { name: music.name }, user, request });
    return ok(music, { status: 201, requestId });
  });
}
