import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameId } from '../../shared/schemas/common.schema';
import {
  CountersDatasetSchema,
  HeroesDatasetSchema,
  MapsDatasetSchema,
  TeamUpsDatasetSchema,
  type GameMetaBundle,
  type TeamUpMeta,
} from '../../shared/schemas/meta.schema';
import {
  buildIndexedGameMeta,
  normalizeLookupKey,
  type IndexedGameMeta,
} from './meta-index';

export { buildIndexedGameMeta, normalizeLookupKey, type IndexedGameMeta };

export interface IMetaProvider {
  loadGameMeta(game: GameId): IndexedGameMeta;
}

function readJsonFile(filePath: string): unknown {
  const raw = readFileSync(filePath, 'utf-8');
  return JSON.parse(raw) as unknown;
}

export function resolveDefaultMetaDir(): string {
  const candidates = [
    resolve(process.cwd(), 'data/meta'),
    resolve(__dirname, '../../../data/meta'),
    resolve(__dirname, '../../../../data/meta'),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) {
      return dir;
    }
  }
  return candidates[0]!;
}

export class MetaLoader implements IMetaProvider {
  private readonly cache = new Map<GameId, IndexedGameMeta>();

  constructor(private readonly metaBaseDir = resolveDefaultMetaDir()) {}

  loadGameMeta(game: GameId): IndexedGameMeta {
    const cached = this.cache.get(game);
    if (cached) return cached;

    const gameDir = resolve(this.metaBaseDir, game);

    const heroesDataset = HeroesDatasetSchema.parse(readJsonFile(resolve(gameDir, 'heroes.json')));
    const mapsDataset = MapsDatasetSchema.parse(readJsonFile(resolve(gameDir, 'maps.json')));
    const countersDataset = CountersDatasetSchema.parse(
      readJsonFile(resolve(gameDir, 'counters.json')),
    );

    let teamUps: TeamUpMeta[] = [];
    if (game === 'marvel-rivals') {
      const teamUpsDataset = TeamUpsDatasetSchema.parse(
        readJsonFile(resolve(gameDir, 'team-ups.json')),
      );
      teamUps = teamUpsDataset.teamUps;
    }

    const bundle: GameMetaBundle = {
      game,
      patch: heroesDataset.patch,
      updatedAt: heroesDataset.updatedAt,
      heroes: heroesDataset.heroes,
      maps: mapsDataset.maps,
      counters: countersDataset.matchups,
      teamUps,
    };

    const indexed = buildIndexedGameMeta(bundle);
    this.cache.set(game, indexed);
    return indexed;
  }

  clearCache(): void {
    this.cache.clear();
  }
}
