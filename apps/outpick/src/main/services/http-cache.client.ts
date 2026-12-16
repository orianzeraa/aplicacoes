import type {
  ApiCacheProvider,
  ApiCacheRepository,
} from '../db/repositories/api-cache.repo';

export type FetchLike = (
  input: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  },
) => Promise<{
  ok: boolean;
  status: number;
  headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export interface CachedJsonRequest {
  cacheKey: string;
  provider: ApiCacheProvider;
  url: string;
  headers?: Record<string, string>;
  ttlMs: number;
  negativeTtlMs?: number;
  timeoutMs?: number;
}

export interface CachedJsonResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  fromCache: boolean;
  isStale: boolean;
  rateLimited: boolean;
  error?: string;
}

/**
 * Cliente HTTP com cache persistente no SQLite (`api_cache`),
 * timeout seguro, controle de cooldown por provider em HTTP 429/503
 * e fallback automático para dados em cache (stale-while-error).
 */
export class HttpCacheClient {
  private readonly fetchFn: FetchLike;
  private readonly providerCooldownUntil = new Map<ApiCacheProvider, number>();

  constructor(
    private readonly apiCache: ApiCacheRepository,
    fetchFn?: FetchLike,
  ) {
    this.fetchFn = fetchFn ?? ((url, init) => fetch(url, init));
  }

  async getJson<T = unknown>(req: CachedJsonRequest): Promise<CachedJsonResult<T>> {
    // 1. Tenta cache fresco no SQLite primeiro
    const fresh = this.apiCache.get<T>(req.cacheKey, { allowStale: false });
    if (fresh) {
      return {
        ok: fresh.httpStatus >= 200 && fresh.httpStatus < 300,
        status: fresh.httpStatus,
        data: fresh.payload,
        fromCache: true,
        isStale: false,
        rateLimited: false,
      };
    }

    // 2. Respeita janela de cooldown se o provider respondeu 429/503 recentemente
    const now = Date.now();
    const cooldownUntil = this.providerCooldownUntil.get(req.provider) ?? 0;
    if (cooldownUntil > now) {
      return this.fallbackToStaleOrError<T>(req.cacheKey, 429, true, 'Provider em cooldown de rate limit.');
    }

    const controller = new AbortController();
    const timeoutMs = req.timeoutMs ?? 6000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetchFn(req.url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Outpick/0.1.0 (Desktop Tactical Assistant)',
          ...req.headers,
        },
        signal: controller.signal,
      });

      // Rate limit ou indisponibilidade temporária -> aplica cooldown + serve cache stale
      if (response.status === 429 || response.status === 503 || response.status === 504) {
        const retryHeader = response.headers?.get('retry-after');
        const retrySeconds = retryHeader ? Number(retryHeader) : NaN;
        const cooldownMs =
          Number.isFinite(retrySeconds) && retrySeconds > 0
            ? Math.min(120_000, retrySeconds * 1000)
            : 15_000;
        this.providerCooldownUntil.set(req.provider, Date.now() + cooldownMs);

        return this.fallbackToStaleOrError<T>(
          req.cacheKey,
          response.status,
          true,
          `Rate limit / indisponibilidade temporária (HTTP ${response.status}).`,
        );
      }

      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (response.ok) {
        this.apiCache.set({
          cacheKey: req.cacheKey,
          provider: req.provider,
          payload: body,
          httpStatus: response.status,
          ttlMs: req.ttlMs,
        });

        return {
          ok: true,
          status: response.status,
          data: body as T,
          fromCache: false,
          isStale: false,
          rateLimited: false,
        };
      }

      // Cache negativo curto para 403/404/422 (evita repetir chamadas a perfis privados/inexistentes)
      if (
        (response.status === 403 || response.status === 404 || response.status === 422) &&
        req.negativeTtlMs &&
        req.negativeTtlMs > 0
      ) {
        this.apiCache.set({
          cacheKey: req.cacheKey,
          provider: req.provider,
          payload: body ?? { status: response.status },
          httpStatus: response.status,
          ttlMs: req.negativeTtlMs,
        });
      }

      return {
        ok: false,
        status: response.status,
        data: body as T | null,
        fromCache: false,
        isStale: false,
        rateLimited: false,
        error: `HTTP ${response.status}`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro de rede';
      return this.fallbackToStaleOrError<T>(req.cacheKey, 0, false, message);
    } finally {
      clearTimeout(timer);
    }
  }

  clearCooldown(provider?: ApiCacheProvider): void {
    if (provider) {
      this.providerCooldownUntil.delete(provider);
    } else {
      this.providerCooldownUntil.clear();
    }
  }

  private fallbackToStaleOrError<T>(
    cacheKey: string,
    status: number,
    rateLimited: boolean,
    error: string,
  ): CachedJsonResult<T> {
    const stale = this.apiCache.get<T>(cacheKey, { allowStale: true });
    if (stale && stale.httpStatus >= 200 && stale.httpStatus < 300) {
      return {
        ok: true,
        status: stale.httpStatus,
        data: stale.payload,
        fromCache: true,
        isStale: true,
        rateLimited,
        error,
      };
    }

    return {
      ok: false,
      status,
      data: null,
      fromCache: false,
      isStale: false,
      rateLimited,
      error,
    };
  }
}
