import type Database from 'better-sqlite3';
import type { GameId } from '../../../shared/schemas/common.schema';
import {
  HeroPoolEntrySchema,
  HeroPoolUpsertSchema,
  type HeroPoolEntry,
  type HeroPoolUpsert,
} from '../../../shared/schemas/settings.schema';

interface HeroPoolRow {
  id: number;
  game: string;
  hero_id: string;
  proficiency: string;
  notes: string;
  updated_at: number;
}

export class HeroPoolRepository {
  constructor(private readonly db: Database.Database) {}

  listByGame(game: GameId): HeroPoolEntry[] {
    const rows = this.db
      .prepare(
        `
        SELECT id, game, hero_id, proficiency, notes, updated_at
        FROM user_hero_pool
        WHERE game = ?
        ORDER BY
          CASE proficiency
            WHEN 'main' THEN 1
            WHEN 'comfortable' THEN 2
            ELSE 3
          END,
          hero_id ASC
      `,
      )
      .all(game) as HeroPoolRow[];

    return rows.map((row) =>
      HeroPoolEntrySchema.parse({
        id: row.id,
        game: row.game,
        heroId: row.hero_id,
        proficiency: row.proficiency,
        notes: row.notes ?? '',
        updatedAt: row.updated_at,
      }),
    );
  }

  upsert(input: HeroPoolUpsert): HeroPoolEntry {
    const data = HeroPoolUpsertSchema.parse(input);
    const now = Date.now();

    this.db
      .prepare(
        `
        INSERT INTO user_hero_pool (game, hero_id, proficiency, notes, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(game, hero_id) DO UPDATE SET
          proficiency = excluded.proficiency,
          notes = excluded.notes,
          updated_at = excluded.updated_at
      `,
      )
      .run(data.game, data.heroId, data.proficiency, data.notes, now);

    const row = this.db
      .prepare(
        `
        SELECT id, game, hero_id, proficiency, notes, updated_at
        FROM user_hero_pool
        WHERE game = ? AND hero_id = ?
      `,
      )
      .get(data.game, data.heroId) as HeroPoolRow;

    return HeroPoolEntrySchema.parse({
      id: row.id,
      game: row.game,
      heroId: row.hero_id,
      proficiency: row.proficiency,
      notes: row.notes ?? '',
      updatedAt: row.updated_at,
    });
  }

  remove(game: GameId, heroId: string): void {
    this.db
      .prepare('DELETE FROM user_hero_pool WHERE game = ? AND hero_id = ?')
      .run(game, heroId);
  }
}
