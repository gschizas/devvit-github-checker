import { redis } from '@devvit/web/server';

const CACHE_TTL_SECONDS = 6 * 60 * 60;
const HANDLED_TTL_SECONDS = 7 * 24 * 60 * 60;
const FILTERED_TTL_SECONDS = 30 * 24 * 60 * 60;
const RATE_LIMIT_KEY = 'githubChecker:rateLimited';

async function setWithTtl(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  await redis.set(key, value);
  await redis.expire(key, ttlSeconds);
}

// Cache successful GitHub lookups so repeat posts of a repo cost no API calls.
export async function cached<T>(
  key: string,
  load: () => Promise<T>
): Promise<T> {
  const hit = await redis.get(key);
  if (hit !== undefined) return JSON.parse(hit) as T;
  const value = await load();
  // JSON cannot represent undefined, so only cache defined results.
  if (value !== undefined) {
    await setWithTtl(key, JSON.stringify(value), CACHE_TTL_SECONDS);
  }
  return value;
}

export async function markHandled(postId: string): Promise<boolean> {
  const key = `githubChecker:handled:${postId}`;
  if (await redis.get(key)) return false;
  await setWithTtl(key, '1', HANDLED_TTL_SECONDS);
  return true;
}

export async function markFilteredForAiFiles(postId: string): Promise<void> {
  await setWithTtl(
    `githubChecker:filteredAi:${postId}`,
    '1',
    FILTERED_TTL_SECONDS
  );
}

export async function isFilteredForAiFiles(postId: string): Promise<boolean> {
  return (await redis.get(`githubChecker:filteredAi:${postId}`)) !== undefined;
}

export async function clearFilteredForAiFiles(postId: string): Promise<void> {
  await redis.del(`githubChecker:filteredAi:${postId}`);
}

export async function getRateLimitedUntil(): Promise<number | undefined> {
  const value = await redis.get(RATE_LIMIT_KEY);
  return value === undefined ? undefined : Number(value);
}

export async function setRateLimitedUntil(resetEpochMs: number): Promise<void> {
  const ttl = Math.min(
    Math.max(Math.ceil((resetEpochMs - Date.now()) / 1000), 60),
    3600
  );
  await setWithTtl(RATE_LIMIT_KEY, String(resetEpochMs), ttl);
}
