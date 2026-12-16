import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { initializeDatabase, type OutpickDatabase } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrations';

describe('Camada SQLite e Repositorios', () => {
  let database: OutpickDatabase;

  beforeEach(() => {
    database = initializeDatabase(':memory:');
  });

  afterEach(() => {
    database.close();
  });

  it('executa migrações de forma idempotente e inicializa user_settings padrão', () => {
    expect(runMigrations(database.db)).toBe(0);

    const settings = database.settings.get();
    expect(settings.defaultGame).toBe('marvel-rivals');
    expect(settings.hotkeyToggleOverlay).toBe('Alt+X');
    expect(settings.hotkeyToggleInteractive).toBe('Alt+I');
    expect(settings.scoringWeights.counter).toBeCloseTo(0.4);

    const updated = database.settings.update({
      defaultGame: 'overwatch',
      overlayOpacity: 0.75,
      hotkeyToggleOverlay: 'Alt+O',
    });
    expect(updated.defaultGame).toBe('overwatch');
    expect(updated.overlayOpacity).toBeCloseTo(0.75);
    expect(updated.hotkeyToggleOverlay).toBe('Alt+O');
  });

  it('gerencia Hero Pool pessoal com ordenação por proficiência', () => {
    database.heroPool.upsert({
      game: 'marvel-rivals',
      heroId: 'namor',
      proficiency: 'learning',
      notes: 'Usar contra dive',
    });
    database.heroPool.upsert({
      game: 'marvel-rivals',
      heroId: 'hela',
      proficiency: 'main',
      notes: 'Pick principal hitscan',
    });
    database.heroPool.upsert({
      game: 'marvel-rivals',
      heroId: 'magneto',
      proficiency: 'comfortable',
      notes: '',
    });

    const pool = database.heroPool.listByGame('marvel-rivals');
    expect(pool.map((p) => p.heroId)).toEqual(['hela', 'magneto', 'namor']);

    database.heroPool.remove('marvel-rivals', 'namor');
    expect(database.heroPool.listByGame('marvel-rivals')).toHaveLength(2);
  });

  it('persiste partidas com snapshots e calcula WR pessoal e piores matchups', () => {
    const now = Date.now();

    database.matches.saveMatchWithSnapshots({
      externalMatchId: 'mr-1',
      game: 'marvel-rivals',
      mapId: 'spider-islands',
      mode: 'convoy',
      gameType: 'Competitive',
      isSimulated: false,
      heroesPlayed: ['hela'],
      primaryHeroId: 'hela',
      outcome: 'victory',
      kills: 24,
      deaths: 5,
      assists: 7,
      durationSeconds: 610,
      startedAt: now - 610_000,
      endedAt: now - 10_000,
      snapshots: [
        {
          snapshotType: 'start',
          alliesHeroes: ['hela', 'doctor-strange'],
          enemiesHeroes: ['iron-man', 'hulk'],
          localHeroId: 'hela',
          swapEvent: null,
          capturedAt: now - 600_000,
        },
      ],
    });

    database.matches.saveMatchWithSnapshots({
      externalMatchId: 'mr-2',
      game: 'marvel-rivals',
      mapId: 'shin-shibuya',
      mode: 'convergence',
      gameType: 'Competitive',
      isSimulated: false,
      heroesPlayed: ['hela'],
      primaryHeroId: 'hela',
      outcome: 'defeat',
      kills: 11,
      deaths: 9,
      assists: 4,
      durationSeconds: 540,
      startedAt: now - 540_000,
      endedAt: now,
      snapshots: [
        {
          snapshotType: 'end',
          alliesHeroes: ['hela', 'luna-snow'],
          enemiesHeroes: ['spider-man', 'venom', 'hulk'],
          localHeroId: 'hela',
          swapEvent: null,
          capturedAt: now,
        },
      ],
    });

    const stats = database.matches.getPersonalStats({
      game: 'marvel-rivals',
      includeSimulated: false,
    });
    expect(stats.totalMatches).toBe(2);
    expect(stats.winRate).toBe(50);
    expect(stats.byHero[0]?.key).toBe('hela');

    const spiderManMatchup = stats.worstEnemyMatchups.find((m) => m.key === 'spider-man');
    const ironManMatchup = stats.worstEnemyMatchups.find((m) => m.key === 'iron-man');
    expect(spiderManMatchup?.winRate).toBe(0);
    expect(ironManMatchup?.winRate).toBe(100);
  });

  it('respeita TTL e leitura stale opcional no api_cache', () => {
    database.apiCache.set({
      cacheKey: 'overfast:player:TeKrop-2217',
      provider: 'overfast',
      payload: { name: 'TeKrop' },
      ttlMs: 60_000,
    });
    expect(database.apiCache.get<{ name: string }>('overfast:player:TeKrop-2217')?.payload.name).toBe(
      'TeKrop',
    );

    database.apiCache.set({
      cacheKey: 'overfast:player:Expired-1234',
      provider: 'overfast',
      payload: { name: 'Expired' },
      ttlMs: 0,
    });
    expect(database.apiCache.get('overfast:player:Expired-1234')).toBeNull();
    expect(
      database.apiCache.get<{ name: string }>('overfast:player:Expired-1234', {
        allowStale: true,
      })?.isStale,
    ).toBe(true);

    expect(database.apiCache.pruneExpired()).toBeGreaterThanOrEqual(1);
  });
});
