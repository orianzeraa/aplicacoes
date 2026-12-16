import type {
  CounterEntry,
  GameMetaBundle,
  HeroMeta,
  MapMeta,
  TeamUpMeta,
} from '../../shared/schemas/meta.schema';

export interface IndexedGameMeta {
  bundle: GameMetaBundle;
  heroById: Map<string, HeroMeta>;
  heroByGepId: Map<string, HeroMeta>;
  heroByNormalizedName: Map<string, HeroMeta>;
  mapById: Map<string, MapMeta>;
  mapByGepId: Map<string, MapMeta>;
  mapByNormalizedName: Map<string, MapMeta>;
  counterByPair: Map<string, CounterEntry>;
  teamUpsByHeroId: Map<string, TeamUpMeta[]>;
}

export function normalizeLookupKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildIndexedGameMeta(bundle: GameMetaBundle): IndexedGameMeta {
  const heroById = new Map<string, HeroMeta>();
  const heroByGepId = new Map<string, HeroMeta>();
  const heroByNormalizedName = new Map<string, HeroMeta>();

  for (const hero of bundle.heroes) {
    heroById.set(hero.id, hero);
    heroByNormalizedName.set(normalizeLookupKey(hero.id), hero);
    heroByNormalizedName.set(normalizeLookupKey(hero.name), hero);
    for (const gepId of hero.gepIds) {
      heroByGepId.set(String(gepId).trim(), hero);
    }
    for (const gepName of hero.gepNames) {
      heroByNormalizedName.set(normalizeLookupKey(gepName), hero);
    }
    for (const alias of hero.aliases) {
      heroByNormalizedName.set(normalizeLookupKey(alias), hero);
    }
  }

  const mapById = new Map<string, MapMeta>();
  const mapByGepId = new Map<string, MapMeta>();
  const mapByNormalizedName = new Map<string, MapMeta>();

  for (const map of bundle.maps) {
    mapById.set(map.id, map);
    mapByNormalizedName.set(normalizeLookupKey(map.id), map);
    mapByNormalizedName.set(normalizeLookupKey(map.name), map);
    for (const gepId of map.gepIds) {
      mapByGepId.set(String(gepId).trim(), map);
    }
    for (const gepName of map.gepNames) {
      mapByNormalizedName.set(normalizeLookupKey(gepName), map);
    }
  }

  const counterByPair = new Map<string, CounterEntry>();
  for (const entry of bundle.counters) {
    counterByPair.set(`${entry.heroId}::${entry.targetHeroId}`, entry);
  }

  const teamUpsByHeroId = new Map<string, TeamUpMeta[]>();
  for (const teamUp of bundle.teamUps) {
    const participants = [teamUp.anchorHeroId, ...teamUp.beneficiaryHeroIds];
    for (const heroId of participants) {
      const list = teamUpsByHeroId.get(heroId) ?? [];
      list.push(teamUp);
      teamUpsByHeroId.set(heroId, list);
    }
  }

  return {
    bundle,
    heroById,
    heroByGepId,
    heroByNormalizedName,
    mapById,
    mapByGepId,
    mapByNormalizedName,
    counterByPair,
    teamUpsByHeroId,
  };
}
