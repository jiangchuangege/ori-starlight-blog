import { randomUUID } from "node:crypto";
import { disableRedis, redisReady } from "./redis";

// Unified cache: Redis when REDIS_URL is configured, otherwise an in-process TTL map.
// Callers never branch on the backend; every operation degrades silently on Redis errors.
type Entry = { value: string; expiresAt: number };

const memory = new Map<string, Entry>();
const MAX_MEMORY_ENTRIES = 5000;
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, entry] of memory) if (entry.expiresAt <= now) memory.delete(key);
  if (memory.size > MAX_MEMORY_ENTRIES) {
    let overflow = memory.size - MAX_MEMORY_ENTRIES;
    for (const key of memory.keys()) {
      if (overflow-- <= 0) break;
      memory.delete(key);
    }
  }
}

function memoryGet(key: string): string | null {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key: string, value: string, ttlSeconds: number) {
  const now = Date.now();
  sweep(now);
  memory.set(key, { value, expiresAt: now + ttlSeconds * 1000 });
}

export async function cacheGet(key: string): Promise<string | null> {
  const client = await redisReady();
  if (client) {
    try {
      return await client.get(key);
    } catch {
      disableRedis();
    }
  }
  return memoryGet(key);
}

export async function cacheSet(key: string, value: string, ttlSeconds: number) {
  const ttl = Math.max(1, Math.ceil(ttlSeconds));
  const client = await redisReady();
  if (client) {
    try {
      await client.set(key, value, "EX", ttl);
      return;
    } catch {
      disableRedis();
    }
  }
  memorySet(key, value, ttl);
}

export async function cacheDel(...keys: string[]) {
  if (!keys.length) return;
  const client = await redisReady();
  if (client) {
    try {
      await client.del(...keys);
    } catch {
      disableRedis();
    }
  }
  for (const key of keys) memory.delete(key);
}

export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const raw = await cacheGet(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number) {
  try {
    await cacheSet(key, JSON.stringify(value), ttlSeconds);
  } catch {
    // Serialization failure must never break the request.
  }
}

// Atomic fixed-window counter: INCR + set TTL only on first hit (single Lua script).
// Returns null when Redis is unavailable so callers can fall back to in-process state.
const INCR_SCRIPT =
  "local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end return c";

export async function cacheIncr(key: string, ttlSeconds: number): Promise<number | null> {
  const client = await redisReady();
  if (!client) return null;
  try {
    const result = await client.eval(INCR_SCRIPT, 1, key, Math.max(1, Math.ceil(ttlSeconds)));
    return typeof result === "number" ? result : Number(result);
  } catch {
    disableRedis();
    return null;
  }
}

export async function cachePttl(key: string): Promise<number | null> {
  const client = await redisReady();
  if (!client) return null;
  try {
    return await client.pttl(key);
  } catch {
    disableRedis();
    return null;
  }
}

// Distributed lock. Returns:
//   null  -> Redis unavailable (caller falls back to in-process guard)
//   ""    -> lock already held by another instance
//   token -> lock acquired
export async function cacheLock(key: string, ttlSeconds: number): Promise<string | null> {
  const client = await redisReady();
  if (!client) return null;
  try {
    const token = randomUUID();
    const result = await client.set(key, token, "EX", Math.max(1, Math.ceil(ttlSeconds)), "NX");
    return result ? token : "";
  } catch {
    disableRedis();
    return null;
  }
}

export async function cacheUnlock(key: string, token: string) {
  const client = await redisReady();
  if (!client) return;
  try {
    const current = await client.get(key);
    if (current === token) await client.del(key);
  } catch {
    disableRedis();
  }
}
