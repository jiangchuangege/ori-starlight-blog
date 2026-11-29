import { Redis } from "ioredis";

// Single shared Redis connection for the whole process.
// Never create additional clients/pools elsewhere — import this module instead.
type State = { client: Redis | null; disabledUntil: number };

const state: State = { client: null, disabledUntil: 0 };
const RETRY_COOLDOWN_MS = 30_000;
const READY_TIMEOUT_MS = 1_600;

export function redisEnabled(): boolean {
  return Boolean(process.env.REDIS_URL?.trim());
}

export function redisClient(): Redis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  // Respect the cooldown before reusing a client that already failed.
  if (Date.now() < state.disabledUntil) return null;
  if (state.client) return state.client;
  try {
    const client = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 1_500,
      retryStrategy: (times) => (times > 2 ? null : 300),
    });
    client.on("error", () => {
      // Mark unavailable; cache layer degrades to in-memory.
      state.disabledUntil = Date.now() + RETRY_COOLDOWN_MS;
    });
    state.client = client;
    return client;
  } catch {
    state.disabledUntil = Date.now() + RETRY_COOLDOWN_MS;
    return null;
  }
}

function waitForReady(client: Redis): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      client.off("ready", onReady);
      client.off("error", onError);
      client.off("end", onEnd);
    };
    const onReady = () => { cleanup(); resolve(); };
    const onError = (error: Error) => { cleanup(); reject(error); };
    const onEnd = () => { cleanup(); reject(new Error("redis connection closed")); };
    const timer = setTimeout(() => { cleanup(); reject(new Error("redis ready timeout")); }, READY_TIMEOUT_MS);
    client.once("ready", onReady);
    client.once("error", onError);
    client.once("end", onEnd);
  });
}

// ioredis throws "Redis is already connecting/connected" if connect() is called
// while a connection attempt is in flight, so branch on the current status.
export async function redisReady(): Promise<Redis | null> {
  const client = redisClient();
  if (!client) return null;
  const current: string = client.status;
  if (current === "ready") return client;
  try {
    if (current === "wait" || current === "end" || current === "close") {
      await client.connect();
    }
    if ((client.status as string) !== "ready") await waitForReady(client);
    return client;
  } catch {
    disableRedis();
    return null;
  }
}

export function disableRedis() {
  state.disabledUntil = Date.now() + RETRY_COOLDOWN_MS;
}
