import type Database from 'better-sqlite3';
import { runMigrations } from './migrations';
import { ApiCacheRepository } from './repositories/api-cache.repo';
import { HeroPoolRepository } from './repositories/hero-pool.repo';
import { MatchesRepository } from './repositories/matches.repo';
import { SettingsRepository } from './repositories/settings.repo';
import { createSqliteConnection } from './sqlite.client';

export interface OutpickDatabase {
  db: Database.Database;
  settings: SettingsRepository;
  heroPool: HeroPoolRepository;
  matches: MatchesRepository;
  apiCache: ApiCacheRepository;
  close(): void;
}

export function initializeDatabase(dbPath: string): OutpickDatabase {
  const db = createSqliteConnection({ dbPath });
  runMigrations(db);

  const apiCache = new ApiCacheRepository(db);
  apiCache.pruneExpired();

  return {
    db,
    settings: new SettingsRepository(db),
    heroPool: new HeroPoolRepository(db),
    matches: new MatchesRepository(db),
    apiCache,
    close: () => {
      db.close();
    },
  };
}
