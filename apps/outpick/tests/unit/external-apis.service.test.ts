import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeDatabase, type OutpickDatabase } from '../../src/main/db/database';
import { HttpCacheClient, type FetchLike } from '../../src/main/services/http-cache.client';
import { MarvelRivalsApiService } from '../../src/main/services/marvel-rivals-api.service';
import { OverFastService, toOverFastPlayerId } from '../../src/main/services/overfast.service';
import { ScoutingService } from '../../src/main/services/scouting.service';

describe('APIs Externas (OverFast API + MarvelRivalsAPI) e Cache SQLite', () => {
  let db: OutpickDatabase;

  beforeEach(() => {
    db = initializeDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('OverFastService: converte BattleTag, faz cache SQLite e extrai rank de perfil público', async () => {
    expect(toOverFastPlayerId('TeKrop#2217')).toBe('TeKrop-2217');

    const fakeFetch = vi.fn<FetchLike>(async (url) => {
      expect(url).toBe('https://overfast-api.tekrop.fr/players/TeKrop-2217/summary');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          username: 'TeKrop',
          privacy: 'public',
          competitive: {
            pc: {
              damage: { division: 'diamond', tier: 2 },
            },
          },
        }),
      };
    });

    const httpCache = new HttpCacheClient(db.apiCache, fakeFetch);
    const overfast = new OverFastService(httpCache);

    const first = await overfast.getPlayerProfile('TeKrop#2217', 'TeKrop');
    expect(first.visibility).toBe('public');
    expect(first.rankLabel).toBe('Diamond 2');
    expect(first.fromCache).toBe(false);
    expect(fakeFetch).toHaveBeenCalledTimes(1);

    // Segunda consulta deve vir direto do cache SQLite (zero chamadas HTTP extras)
    const second = await overfast.getPlayerProfile('TeKrop#2217', 'TeKrop');
    expect(second.fromCache).toBe(true);
    expect(second.rankLabel).toBe('Diamond 2');
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it('OverFastService: retorna estado elegante Perfil Privado quando privacy=private ou HTTP 404', async () => {
    const fakeFetch = vi.fn<FetchLike>(async (url) => {
      if (url.includes('HiddenOne')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ username: 'HiddenOne', privacy: 'private' }),
        };
      }
      return {
        ok: false,
        status: 404,
        json: async () => ({ error: 'Player not found' }),
      };
    });

    const httpCache = new HttpCacheClient(db.apiCache, fakeFetch);
    const overfast = new OverFastService(httpCache);

    const privateProfile = await overfast.getPlayerProfile('HiddenOne#1234', 'HiddenOne');
    expect(privateProfile.visibility).toBe('private');

    const notFoundProfile = await overfast.getPlayerProfile('Ghost#9999', 'Ghost');
    expect(notFoundProfile.visibility).toBe('private');
  });

  it('HttpCacheClient: serve cache stale quando API retorna HTTP 429 (rate limit)', async () => {
    // Semeia uma entrada já expirada no SQLite
    db.apiCache.set({
      cacheKey: 'overfast:player:summary:CachedPlayer-1000',
      provider: 'overfast',
      payload: {
        username: 'CachedPlayer',
        privacy: 'public',
        competitive: { pc: { support: { division: 'master', tier: 4 } } },
      },
      ttlMs: 0,
    });

    const fakeFetch = vi.fn<FetchLike>(async () => ({
      ok: false,
      status: 429,
      headers: { get: (h) => (h.toLowerCase() === 'retry-after' ? '30' : null) },
      json: async () => ({ detail: 'Too Many Requests' }),
    }));

    const httpCache = new HttpCacheClient(db.apiCache, fakeFetch);
    const overfast = new OverFastService(httpCache);

    const profile = await overfast.getPlayerProfile('CachedPlayer#1000', 'CachedPlayer');
    expect(profile.visibility).toBe('public');
    expect(profile.rankLabel).toBe('Master 4');
    expect(profile.fromCache).toBe(true);
    expect(profile.note).toContain('cache');
  });

  it('MarvelRivalsApiService: respeita nomes ocultos (*****) e modo offline sem API key', async () => {
    const fakeFetch = vi.fn<FetchLike>();
    const httpCache = new HttpCacheClient(db.apiCache, fakeFetch);
    const mrApi = new MarvelRivalsApiService(httpCache, () => null);

    // Nome oculto no Diamante 3+ -> zero chamadas de rede
    const hidden = await mrApi.getPlayerProfile('123456', '*****');
    expect(hidden.visibility).toBe('private');
    expect(fakeFetch).not.toHaveBeenCalled();

    // Sem API key -> degrada de forma limpa para modo offline
    const noKey = await mrApi.getPlayerProfile('123456', 'StarkMain');
    expect(noKey.visibility).toBe('unavailable');
    expect(fakeFetch).not.toHaveBeenCalled();
  });

  it('MarvelRivalsApiService + ScoutingService: envia header x-api-key e extrai WR e top heróis', async () => {
    const fakeFetch = vi.fn<FetchLike>(async (_url, init) => {
      expect(init?.headers?.['x-api-key']).toBe('test-secret-key');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          player: { name: 'StarkMain', rank: { rank: 'Grandmaster II' } },
          overall_stats: { total_matches: 100, total_wins: 58 },
          heroes_ranked: [
            { hero_id: '1034', hero_name: 'Iron Man', matches: 60, wins: 36, play_time: 7200 },
            { hero_id: '1024', hero_name: 'Hela', matches: 40, wins: 22, play_time: 4800 },
          ],
        }),
      };
    });

    const httpCache = new HttpCacheClient(db.apiCache, fakeFetch);
    const scouting = new ScoutingService(
      new OverFastService(httpCache),
      new MarvelRivalsApiService(httpCache, () => 'test-secret-key'),
    );

    const profile = await scouting.getPlayerProfile({
      game: 'marvel-rivals',
      playerKey: '998877',
      displayName: 'StarkMain',
    });

    expect(profile.visibility).toBe('public');
    expect(profile.rankLabel).toBe('Grandmaster II');
    expect(profile.winRate).toBe(58);
    expect(profile.topHeroes).toHaveLength(2);
    expect(profile.topHeroes[0]?.heroName).toBe('Iron Man');
  });
});
