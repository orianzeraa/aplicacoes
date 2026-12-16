import type Database from 'better-sqlite3';
import type { GameId, MatchOutcome } from '../../../shared/schemas/common.schema';
import {
  MatchRecordSchema,
  PersonalStatsSummarySchema,
  type MatchRecord,
  type MatchSnapshotRecord,
  type PersonalStatRow,
  type PersonalStatsSummary,
} from '../../../shared/schemas/settings.schema';

export interface CreateMatchInput {
  externalMatchId: string | null;
  game: GameId;
  mapId: string;
  mode: string;
  gameType: string;
  isSimulated: boolean;
  heroesPlayed: string[];
  primaryHeroId: string | null;
  outcome: MatchOutcome;
  kills: number;
  deaths: number;
  assists: number;
  durationSeconds: number;
  startedAt: number;
  endedAt: number;
  snapshots: MatchSnapshotRecord[];
}

interface MatchRow {
  id: number;
  external_match_id: string | null;
  game: string;
  map_id: string;
  mode: string;
  game_type: string;
  is_simulated: number;
  heroes_played_json: string;
  primary_hero_id: string | null;
  outcome: string;
  kills: number;
  deaths: number;
  assists: number;
  duration_seconds: number;
  started_at: number;
  ended_at: number;
}

interface SnapshotEnemiesRow {
  match_id: number;
  outcome: string;
  enemies_heroes_json: string;
}

function toWinRate(wins: number, matches: number): number {
  if (matches === 0) return 0;
  return Math.round((wins / matches) * 1000) / 10;
}

export class MatchesRepository {
  constructor(private readonly db: Database.Database) {}

  saveMatchWithSnapshots(input: CreateMatchInput): MatchRecord {
    const insertTx = this.db.transaction((): number => {
      const result = this.db
        .prepare(
          `
          INSERT INTO matches (
            external_match_id,
            game,
            map_id,
            mode,
            game_type,
            is_simulated,
            heroes_played_json,
            primary_hero_id,
            outcome,
            kills,
            deaths,
            assists,
            duration_seconds,
            started_at,
            ended_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(game, external_match_id) WHERE external_match_id IS NOT NULL
          DO UPDATE SET
            heroes_played_json = excluded.heroes_played_json,
            primary_hero_id = excluded.primary_hero_id,
            outcome = excluded.outcome,
            kills = excluded.kills,
            deaths = excluded.deaths,
            assists = excluded.assists,
            duration_seconds = excluded.duration_seconds,
            ended_at = excluded.ended_at
        `,
        )
        .run(
          input.externalMatchId,
          input.game,
          input.mapId,
          input.mode,
          input.gameType,
          input.isSimulated ? 1 : 0,
          JSON.stringify(input.heroesPlayed),
          input.primaryHeroId,
          input.outcome,
          input.kills,
          input.deaths,
          input.assists,
          input.durationSeconds,
          input.startedAt,
          input.endedAt,
        );

      let matchId = Number(result.lastInsertRowid);
      if (matchId === 0 && input.externalMatchId) {
        const existing = this.db
          .prepare('SELECT id FROM matches WHERE game = ? AND external_match_id = ?')
          .get(input.game, input.externalMatchId) as { id: number } | undefined;
        if (existing) {
          matchId = existing.id;
        }
      }

      if (input.snapshots.length > 0) {
        this.db.prepare('DELETE FROM match_snapshots WHERE match_id = ?').run(matchId);
        const insertSnap = this.db.prepare(
          `
          INSERT INTO match_snapshots (
            match_id,
            snapshot_type,
            allies_heroes_json,
            enemies_heroes_json,
            local_hero_id,
            swap_event_json,
            captured_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        );

        for (const snap of input.snapshots) {
          insertSnap.run(
            matchId,
            snap.snapshotType,
            JSON.stringify(snap.alliesHeroes),
            JSON.stringify(snap.enemiesHeroes),
            snap.localHeroId,
            snap.swapEvent ? JSON.stringify(snap.swapEvent) : null,
            snap.capturedAt,
          );
        }
      }

      return matchId;
    });

    const id = insertTx();
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(id) as MatchRow;
    return this.mapRow(row);
  }

  list(params: { game: GameId; includeSimulated?: boolean; limit?: number }): MatchRecord[] {
    const includeSimulated = params.includeSimulated ?? true;
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

    const rows = (
      includeSimulated
        ? this.db
            .prepare(
              'SELECT * FROM matches WHERE game = ? ORDER BY ended_at DESC LIMIT ?',
            )
            .all(params.game, limit)
        : this.db
            .prepare(
              'SELECT * FROM matches WHERE game = ? AND is_simulated = 0 ORDER BY ended_at DESC LIMIT ?',
            )
            .all(params.game, limit)
    ) as MatchRow[];

    return rows.map((row) => this.mapRow(row));
  }

  delete(matchId: number): void {
    this.db.prepare('DELETE FROM matches WHERE id = ?').run(matchId);
  }

  getPersonalStats(params: {
    game: GameId;
    includeSimulated?: boolean;
  }): PersonalStatsSummary {
    const matches = this.list({
      game: params.game,
      includeSimulated: params.includeSimulated ?? true,
      limit: 200,
    });

    const decided = matches.filter((m) => m.outcome === 'victory' || m.outcome === 'defeat');
    const wins = decided.filter((m) => m.outcome === 'victory').length;
    const losses = decided.length - wins;

    const heroAgg = new Map<string, { matches: number; wins: number; losses: number }>();
    const mapAgg = new Map<string, { matches: number; wins: number; losses: number }>();

    for (const match of decided) {
      const isWin = match.outcome === 'victory';
      const heroKey = match.primaryHeroId ?? match.heroesPlayed[0];
      if (heroKey) {
        const entry = heroAgg.get(heroKey) ?? { matches: 0, wins: 0, losses: 0 };
        entry.matches += 1;
        if (isWin) entry.wins += 1;
        else entry.losses += 1;
        heroAgg.set(heroKey, entry);
      }

      const mapEntry = mapAgg.get(match.mapId) ?? { matches: 0, wins: 0, losses: 0 };
      mapEntry.matches += 1;
      if (isWin) mapEntry.wins += 1;
      else mapEntry.losses += 1;
      mapAgg.set(match.mapId, mapEntry);
    }

    // Agrega taxa de vitória pessoal contra cada herói inimigo enfrentado nos snapshots
    const includeSimulated = params.includeSimulated ?? true;
    const snapshotRows = (
      includeSimulated
        ? this.db
            .prepare(
              `
              SELECT m.id AS match_id, m.outcome, s.enemies_heroes_json
              FROM match_snapshots s
              INNER JOIN matches m ON m.id = s.match_id
              WHERE m.game = ? AND m.outcome IN ('victory', 'defeat')
            `,
            )
            .all(params.game)
        : this.db
            .prepare(
              `
              SELECT m.id AS match_id, m.outcome, s.enemies_heroes_json
              FROM match_snapshots s
              INNER JOIN matches m ON m.id = s.match_id
              WHERE m.game = ? AND m.is_simulated = 0 AND m.outcome IN ('victory', 'defeat')
            `,
            )
            .all(params.game)
    ) as SnapshotEnemiesRow[];

    const matchEnemySets = new Map<number, { outcome: string; enemies: Set<string> }>();
    for (const row of snapshotRows) {
      const current = matchEnemySets.get(row.match_id) ?? {
        outcome: row.outcome,
        enemies: new Set<string>(),
      };
      try {
        const list = JSON.parse(row.enemies_heroes_json) as unknown;
        if (Array.isArray(list)) {
          for (const heroId of list) {
            if (typeof heroId === 'string' && heroId.length > 0) {
              current.enemies.add(heroId);
            }
          }
        }
      } catch {
        // Ignora snapshot malformado
      }
      matchEnemySets.set(row.match_id, current);
    }

    const enemyAgg = new Map<string, { matches: number; wins: number; losses: number }>();
    for (const { outcome, enemies } of matchEnemySets.values()) {
      const isWin = outcome === 'victory';
      for (const enemyHeroId of enemies) {
        const entry = enemyAgg.get(enemyHeroId) ?? { matches: 0, wins: 0, losses: 0 };
        entry.matches += 1;
        if (isWin) entry.wins += 1;
        else entry.losses += 1;
        enemyAgg.set(enemyHeroId, entry);
      }
    }

    const toRows = (
      map: Map<string, { matches: number; wins: number; losses: number }>,
      ascendingWinRate = false,
    ): PersonalStatRow[] =>
      Array.from(map.entries())
        .map(([key, stats]) => ({
          key,
          matches: stats.matches,
          wins: stats.wins,
          losses: stats.losses,
          winRate: toWinRate(stats.wins, stats.matches),
        }))
        .sort((a, b) =>
          ascendingWinRate
            ? a.winRate - b.winRate || b.matches - a.matches
            : b.matches - a.matches || b.winRate - a.winRate,
        );

    return PersonalStatsSummarySchema.parse({
      game: params.game,
      totalMatches: decided.length,
      wins,
      losses,
      winRate: toWinRate(wins, decided.length),
      byHero: toRows(heroAgg, false),
      byMap: toRows(mapAgg, false),
      worstEnemyMatchups: toRows(enemyAgg, true).slice(0, 10),
    });
  }

  private mapRow(row: MatchRow): MatchRecord {
    let heroesPlayed: string[] = [];
    try {
      const parsed = JSON.parse(row.heroes_played_json) as unknown;
      if (Array.isArray(parsed)) {
        heroesPlayed = parsed.filter((item): item is string => typeof item === 'string');
      }
    } catch {
      heroesPlayed = [];
    }

    return MatchRecordSchema.parse({
      id: row.id,
      externalMatchId: row.external_match_id,
      game: row.game,
      mapId: row.map_id,
      mode: row.mode,
      gameType: row.game_type,
      isSimulated: row.is_simulated === 1,
      heroesPlayed,
      primaryHeroId: row.primary_hero_id,
      outcome: row.outcome,
      kills: row.kills,
      deaths: row.deaths,
      assists: row.assists,
      durationSeconds: row.duration_seconds,
      startedAt: row.started_at,
      endedAt: row.ended_at,
    });
  }
}
