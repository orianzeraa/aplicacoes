import type Database from 'better-sqlite3';

export type ApiCacheProvider = 'overfast' | 'marvel-rivals-api' | 'meta-remote';

export interface CachedEntry<T = unknown> {
  cacheKey: string;
  provider: ApiCacheProvider;
  payload: T;
  httpStatus: number;
  fetchedAt: number;
  expiresAt: number;
  isStale: boolean;
}

interface CacheRow {
  cache_key: string;
  provider: ApiCacheProvider;
  payload_json: string;
  http_status: number;
  fetched_at: number;
  expires_at: number;
}

export class ApiCacheRepository {
  constructor(private readonly db: Database.Database) {}

  get<T = unknown>(cacheKey: string, options?: { allowStale?: boolean }): CachedEntry<T> | null {
    const row = this.db
      .prepare(
        `
        SELECT cache_key, provider, payload_json, http_status, fetched_at, expires_at
        FROM api_cache
        WHERE cache_key = ?
      `,
      )
      .get(cacheKey) as CacheRow | undefined;

    if (!row) return null;

    const now = Date.now();
    const isStale = row.expires_at <= now;
    if (isStale && !options?.allowStale) {
      return null;
    }

    try {
      const payload = JSON.parse(row.payload_json) as T;
      return {
        cacheKey: row.cache_key,
        provider: row.provider,
        payload,
        httpStatus: row.http_status,
        fetchedAt: row.fetched_at,
        expiresAt: row.expires_at,
        isStale,
      };
    } catch {
      return null;
    }
  }

  set(params: {
    cacheKey: string;
    provider: ApiCacheProvider;
    payload: unknown;
    ttlMs: number;
    httpStatus?: number;
  }): void {
    const now = Date.now();
    const expiresAt = now + Math.max(0, params.ttlMs);

    this.db
      .prepare(
        `
        INSERT INTO api_cache (cache_key, provider, payload_json, http_status, fetched_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          provider = excluded.provider,
          payload_json = excluded.payload_json,
          http_status = excluded.http_status,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at
      `,
      )
      .run(
        params.cacheKey,
        params.provider,
        JSON.stringify(params.payload),
        params.httpStatus ?? 200,
        now,
        expiresAt,
      );
  }

  pruneExpired(now = Date.now()): number {
    const result = this.db.prepare('DELETE FROM api_cache WHERE expires_at <= ?').run(now);
    return result.changes;
  }
}
