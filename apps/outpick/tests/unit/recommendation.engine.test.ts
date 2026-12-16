import { describe, expect, it } from 'vitest';
import { MetaLoader } from '../../src/core/engine/meta-loader';
import { RecommendationEngine } from '../../src/core/engine/recommendation.engine';
import { DEFAULT_SCORING_WEIGHTS } from '../../src/shared/schemas/engine.schema';
import type { HeroPoolEntry } from '../../src/shared/schemas/settings.schema';

describe('RecommendationEngine (Scoring Engine)', () => {
  const metaLoader = new MetaLoader();
  const engine = new RecommendationEngine(metaLoader);

  it('aplica exatamente a fórmula ponderada 40/25/15/10/10 e respeita filtro de função e bans', () => {
    const result = engine.evaluate({
      game: 'marvel-rivals',
      mapId: 'spider-islands',
      allyHeroIds: ['doctor-strange', 'groot', 'cloak-and-dagger', 'loki'],
      enemyHeroIds: ['iron-man', 'storm', 'hulk', 'magneto', 'luna-snow', 'mantis'],
      bannedHeroIds: ['wolverine'],
      localHeroId: null,
      roleFilter: 'duelist',
      weights: DEFAULT_SCORING_WEIGHTS,
      limit: 5,
    });

    expect(result.topRecommendations.length).toBeGreaterThanOrEqual(3);
    expect(result.topRecommendations.every((r) => r.role === 'duelist')).toBe(true);
    expect(result.topRecommendations.some((r) => r.heroId === 'wolverine')).toBe(false);

    // Hela é o principal counter hitscan contra Iron Man + Storm em Spider-Islands
    const top1 = result.topRecommendations[0]!;
    expect(top1.heroId).toBe('hela');
    expect(top1.reasons.some((r) => r.label.includes('Iron Man') || r.label.includes('Storm'))).toBe(
      true,
    );

    // Verifica precisão da fórmula ponderada
    const b = top1.breakdown;
    const expected =
      Math.round(
        (b.counterScore * 0.4 +
          b.synergyScore * 0.25 +
          b.mapWinRateScore * 0.15 +
          b.metaTierScore * 0.1 +
          b.userPoolBonus * 0.1) *
          10,
      ) / 10;
    expect(top1.finalScore).toBeCloseTo(expected, 1);
  });

  it('Marvel Rivals: dá bônus real de Team-Up (Gamma Charge / Chilling Charisma) no SynergyScore', () => {
    const withoutLuna = engine.evaluate({
      game: 'marvel-rivals',
      mapId: 'shin-shibuya',
      allyHeroIds: ['doctor-strange', 'cloak-and-dagger'],
      enemyHeroIds: ['spider-man', 'venom', 'hulk'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'duelist',
    });

    const withLuna = engine.evaluate({
      game: 'marvel-rivals',
      mapId: 'shin-shibuya',
      allyHeroIds: ['doctor-strange', 'luna-snow'],
      enemyHeroIds: ['spider-man', 'venom', 'hulk'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'duelist',
    });

    const namorWithout = withoutLuna.topRecommendations.find((r) => r.heroId === 'namor')!;
    const namorWith = withLuna.topRecommendations.find((r) => r.heroId === 'namor')!;

    expect(namorWith.activatesTeamUps).toContain('Chilling Charisma');
    expect(namorWith.breakdown.synergyScore).toBeGreaterThan(namorWithout.breakdown.synergyScore);
    expect(namorWith.reasons.some((r) => r.label.includes('Chilling Charisma'))).toBe(true);
    expect(withLuna.topRecommendations[0]?.heroId).toBe('namor');
  });

  it('Marvel Rivals: sugere bans estratégicos protegendo a Hero Pool do usuário', () => {
    const userPool: HeroPoolEntry[] = [
      { id: 1, game: 'marvel-rivals', heroId: 'iron-man', proficiency: 'main', notes: '', updatedAt: 1 },
      { id: 2, game: 'marvel-rivals', heroId: 'storm', proficiency: 'comfortable', notes: '', updatedAt: 1 },
    ];

    const result = engine.evaluate({
      game: 'marvel-rivals',
      mapId: 'spider-islands',
      allyHeroIds: [],
      enemyHeroIds: [],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: null,
      userPool,
    });

    expect(result.banSuggestions).toHaveLength(3);
    // Hela countera Iron Man e Storm e é Tier S no mapa -> deve liderar os bans sugeridos
    expect(result.banSuggestions[0]?.heroId).toBe('hela');
    // Não deve sugerir banir o próprio Main do usuário
    expect(result.banSuggestions.some((b) => b.heroId === 'iron-man')).toBe(false);
  });

  it('Overwatch: detecta arquétipo Dive/Brawl/Poke, suporta 5v5/6v6 e ajusta score pela geometria do mapa', () => {
    const gibraltarDive = engine.evaluate({
      game: 'overwatch',
      mapId: 'watchpoint-gibraltar',
      allyHeroIds: ['winston', 'tracer', 'ana', 'kiriko'],
      enemyHeroIds: ['widowmaker', 'sigma', 'ashe', 'baptiste', 'mercy'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'damage',
    });

    expect(gibraltarDive.allyArchetype).toBe('dive');
    expect(gibraltarDive.enemyArchetype).toBe('poke');
    // Genji ou Echo devem pontuar muito bem pela sinergia Dive + high ground + Nanoblade
    const genji = gibraltarDive.topRecommendations.find((r) => r.heroId === 'genji')!;
    expect(genji.breakdown.synergyScore).toBeGreaterThan(60);
    expect(genji.breakdown.mapWinRateScore).toBeGreaterThan(60);

    // 6v6 Brawl em King's Row
    const kingsRow6v6 = engine.evaluate({
      game: 'overwatch',
      mapId: 'kings-row',
      allyHeroIds: ['reinhardt', 'zarya', 'reaper', 'cassidy', 'baptiste'],
      enemyHeroIds: ['orisa', 'sigma', 'bastion', 'ashe', 'ana', 'kiriko'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'support',
    });
    expect(kingsRow6v6.allyArchetype).toBe('brawl');
    // Lucio completa o Brawl com Reinhardt + Speed Boost + alto WR em King's Row
    expect(kingsRow6v6.topRecommendations[0]?.heroId).toBe('lucio');
  });

  it('destaca heróis da Minha Hero Pool e respeita poolBoostMultiplier', () => {
    const userPool: HeroPoolEntry[] = [
      { id: 1, game: 'overwatch', heroId: 'soldier-76', proficiency: 'main', notes: '', updatedAt: 1 },
    ];

    const withoutPool = engine.evaluate({
      game: 'overwatch',
      mapId: 'ilios',
      allyHeroIds: ['reinhardt', 'lucio'],
      enemyHeroIds: ['pharah', 'mercy'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'damage',
    });

    const withPool = engine.evaluate({
      game: 'overwatch',
      mapId: 'ilios',
      allyHeroIds: ['reinhardt', 'lucio'],
      enemyHeroIds: ['pharah', 'mercy'],
      bannedHeroIds: [],
      localHeroId: null,
      roleFilter: 'damage',
      userPool,
      poolBoostMultiplier: 1.0,
    });

    const soldierBefore = withoutPool.topRecommendations.find((r) => r.heroId === 'soldier-76')!;
    const soldierAfter = withPool.topRecommendations.find((r) => r.heroId === 'soldier-76')!;

    expect(soldierBefore.inUserPool).toBe(false);
    expect(soldierAfter.inUserPool).toBe(true);
    expect(soldierAfter.breakdown.userPoolBonus).toBe(100);
    expect(soldierAfter.finalScore).toBeGreaterThan(soldierBefore.finalScore);
    expect(soldierAfter.reasons.some((r) => r.category === 'pool')).toBe(true);
  });

  it('executa em menos de 10ms sob recálculos repetidos (garantia de performance in-game)', () => {
    // Warm-up do cache do MetaLoader
    engine.evaluate({
      game: 'marvel-rivals',
      mapId: 'hall-of-djalia',
      allyHeroIds: ['doctor-strange', 'hulk', 'luna-snow'],
      enemyHeroIds: ['iron-man', 'storm', 'venom', 'spider-man', 'mantis', 'loki'],
      bannedHeroIds: ['hela'],
      localHeroId: null,
      roleFilter: null,
    });

    let maxDurationMs = 0;
    for (let i = 0; i < 50; i += 1) {
      const res = engine.evaluate({
        game: i % 2 === 0 ? 'marvel-rivals' : 'overwatch',
        mapId: i % 2 === 0 ? 'spider-islands' : 'watchpoint-gibraltar',
        allyHeroIds: i % 2 === 0 ? ['doctor-strange', 'hulk', 'luna-snow'] : ['winston', 'tracer', 'ana'],
        enemyHeroIds:
          i % 2 === 0
            ? ['iron-man', 'storm', 'venom', 'spider-man', 'mantis', 'loki']
            : ['pharah', 'mercy', 'dva', 'echo', 'kiriko'],
        bannedHeroIds: [],
        localHeroId: null,
        roleFilter: null,
      });
      if (res.computedInMs > maxDurationMs) {
        maxDurationMs = res.computedInMs;
      }
    }

    expect(maxDurationMs).toBeLessThan(10);
  });
});
