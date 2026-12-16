import type Database from 'better-sqlite3';
import { DEFAULT_SCORING_WEIGHTS } from '../../shared/schemas/engine.schema';
import { DEFAULT_OVERLAY_WIDGETS } from '../../shared/schemas/settings.schema';

interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS user_settings (
          id                        INTEGER PRIMARY KEY CHECK (id = 1),
          default_game              TEXT NOT NULL DEFAULT 'marvel-rivals'
                                    CHECK (default_game IN ('marvel-rivals', 'overwatch')),
          hotkey_toggle_overlay     TEXT NOT NULL DEFAULT 'Alt+X',
          hotkey_toggle_interactive TEXT NOT NULL DEFAULT 'Alt+I',
          overlay_enabled           INTEGER NOT NULL DEFAULT 1 CHECK (overlay_enabled IN (0, 1)),
          overlay_opacity           REAL NOT NULL DEFAULT 0.90 CHECK (overlay_opacity >= 0.30 AND overlay_opacity <= 1.00),
          overlay_widgets_json      TEXT NOT NULL DEFAULT '{}',
          scoring_weights_json      TEXT NOT NULL DEFAULT '{"counter":0.40,"synergy":0.25,"mapWinRate":0.15,"metaTier":0.10,"userPool":0.10}',
          pool_boost_multiplier     REAL NOT NULL DEFAULT 1.00 CHECK (pool_boost_multiplier >= 0.00 AND pool_boost_multiplier <= 2.00),
          marvel_rivals_api_key     TEXT,
          updated_at                INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_hero_pool (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          game         TEXT NOT NULL CHECK (game IN ('marvel-rivals', 'overwatch')),
          hero_id      TEXT NOT NULL,
          proficiency  TEXT NOT NULL CHECK (proficiency IN ('main', 'comfortable', 'learning')),
          notes        TEXT DEFAULT '',
          updated_at   INTEGER NOT NULL,
          UNIQUE (game, hero_id)
        );

        CREATE INDEX IF NOT EXISTS idx_user_hero_pool_game
          ON user_hero_pool (game, proficiency);

        CREATE TABLE IF NOT EXISTS matches (
          id                 INTEGER PRIMARY KEY AUTOINCREMENT,
          external_match_id  TEXT,
          game               TEXT NOT NULL CHECK (game IN ('marvel-rivals', 'overwatch')),
          map_id             TEXT NOT NULL,
          mode               TEXT NOT NULL,
          game_type          TEXT NOT NULL DEFAULT 'unknown',
          is_simulated       INTEGER NOT NULL DEFAULT 0 CHECK (is_simulated IN (0, 1)),
          heroes_played_json TEXT NOT NULL,
          primary_hero_id    TEXT,
          outcome            TEXT NOT NULL CHECK (outcome IN ('victory', 'defeat', 'draw', 'abandoned', 'unknown')),
          kills              INTEGER NOT NULL DEFAULT 0,
          deaths             INTEGER NOT NULL DEFAULT 0,
          assists            INTEGER NOT NULL DEFAULT 0,
          duration_seconds   INTEGER NOT NULL DEFAULT 0,
          started_at         INTEGER NOT NULL,
          ended_at           INTEGER NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_game_external_id
          ON matches (game, external_match_id)
          WHERE external_match_id IS NOT NULL;

        CREATE INDEX IF NOT EXISTS idx_matches_game_ended_at
          ON matches (game, ended_at DESC);

        CREATE INDEX IF NOT EXISTS idx_matches_game_map
          ON matches (game, map_id);

        CREATE TABLE IF NOT EXISTS match_snapshots (
          id                  INTEGER PRIMARY KEY AUTOINCREMENT,
          match_id            INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
          snapshot_type       TEXT NOT NULL CHECK (snapshot_type IN ('start', 'swap', 'round', 'end')),
          allies_heroes_json  TEXT NOT NULL,
          enemies_heroes_json TEXT NOT NULL,
          local_hero_id       TEXT,
          swap_event_json     TEXT,
          captured_at         INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_match_snapshots_match_id
          ON match_snapshots (match_id, captured_at ASC);

        CREATE TABLE IF NOT EXISTS api_cache (
          cache_key    TEXT PRIMARY KEY,
          provider     TEXT NOT NULL CHECK (provider IN ('overfast', 'marvel-rivals-api', 'meta-remote')),
          payload_json TEXT NOT NULL,
          http_status  INTEGER NOT NULL DEFAULT 200,
          fetched_at   INTEGER NOT NULL,
          expires_at   INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_api_cache_expires_at
          ON api_cache (expires_at);
      `);

      const now = Date.now();
      db.prepare(
        `
        INSERT OR IGNORE INTO user_settings (
          id,
          default_game,
          hotkey_toggle_overlay,
          hotkey_toggle_interactive,
          overlay_enabled,
          overlay_opacity,
          overlay_widgets_json,
          scoring_weights_json,
          pool_boost_multiplier,
          marvel_rivals_api_key,
          updated_at
        ) VALUES (1, 'marvel-rivals', 'Alt+X', 'Alt+I', 1, 0.90, ?, ?, 1.00, NULL, ?)
      `,
      ).run(
        JSON.stringify(DEFAULT_OVERLAY_WIDGETS),
        JSON.stringify(DEFAULT_SCORING_WEIGHTS),
        now,
      );
    },
  },
];

export function runMigrations(db: Database.Database): number {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     INTEGER PRIMARY KEY,
      name        TEXT NOT NULL,
      applied_at  INTEGER NOT NULL
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: number }>;
  const applied = new Set(appliedRows.map((row) => row.version));

  let appliedCount = 0;

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }

    const applyTx = db.transaction(() => {
      migration.up(db);
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
      ).run(migration.version, migration.name, Date.now());
    });

    applyTx();
    appliedCount += 1;
  }

  return appliedCount;
}
