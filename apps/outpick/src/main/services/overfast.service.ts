import { z } from 'zod';
import {
  PlayerScoutingProfileSchema,
  type PlayerScoutingProfile,
} from '../../shared/schemas/external-api.schema';
import type { HttpCacheClient } from './http-cache.client';

const OVERFAST_BASE_URL = 'https://overfast-api.tekrop.fr';
const PROFILE_TTL_MS = 30 * 60 * 1000; // 30 minutos
const PRIVATE_PROFILE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

const OverFastRoleRankSchema = z
  .object({
    division: z.string().optional(),
    tier: z.number().optional(),
  })
  .nullable()
  .optional();

const OverFastPlayerSummarySchema = z.object({
  username: z.string().optional(),
  privacy: z.enum(['public', 'private']).optional(),
  competitive: z
    .object({
      pc: z
        .object({
          tank: OverFastRoleRankSchema,
          damage: OverFastRoleRankSchema,
          support: OverFastRoleRankSchema,
          open: OverFastRoleRankSchema,
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const OverFastHeroListItemSchema = z.object({
  key: z.string(),
  name: z.string(),
  role: z.string(),
});

const OverFastMapListItemSchema = z.object({
  name: z.string(),
  gamemodes: z.array(z.string()).default([]),
});

function formatDivisionLabel(division?: string, tier?: number): string | null {
  if (!division) return null;
  const formatted = division.charAt(0).toUpperCase() + division.slice(1).toLowerCase();
  return typeof tier === 'number' ? `${formatted} ${tier}` : formatted;
}

function extractBestRank(parsed: z.infer<typeof OverFastPlayerSummarySchema>): string | null {
  const pc = parsed.competitive?.pc;
  if (!pc) return null;

  const candidates = [pc.tank, pc.damage, pc.support, pc.open];
  for (const roleRank of candidates) {
    const label = formatDivisionLabel(roleRank?.division, roleRank?.tier);
    if (label) return label;
  }
  return null;
}

export function toOverFastPlayerId(playerKey: string): string {
  return playerKey.trim().replace(/#/g, '-');
}

/**
 * Cliente da OverFast API (Overwatch) com validação Zod, cache SQLite TTL
 * e tratamento elegante de perfis privados e rate limits.
 */
export class OverFastService {
  constructor(private readonly httpCache: HttpCacheClient) {}

  async getPlayerProfile(playerKey: string, displayName: string): Promise<PlayerScoutingProfile> {
    const overfastId = toOverFastPlayerId(playerKey);
    const cacheKey = `overfast:player:summary:${overfastId}`;
    const url = `${OVERFAST_BASE_URL}/players/${encodeURIComponent(overfastId)}/summary`;

    const res = await this.httpCache.getJson<unknown>({
      cacheKey,
      provider: 'overfast',
      url,
      ttlMs: PROFILE_TTL_MS,
      negativeTtlMs: PRIVATE_PROFILE_TTL_MS,
    });

    if (!res.ok) {
      if (res.status === 404 || res.status === 422 || res.status === 403) {
        return PlayerScoutingProfileSchema.parse({
          game: 'overwatch',
          playerKey,
          displayName,
          visibility: 'private',
          rankLabel: null,
          winRate: null,
          topHeroes: [],
          fromCache: res.fromCache,
          fetchedAt: Date.now(),
          note: 'Perfil privado ou não localizado na OverFast API.',
        });
      }

      return PlayerScoutingProfileSchema.parse({
        game: 'overwatch',
        playerKey,
        displayName,
        visibility: 'unavailable',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: res.rateLimited
          ? 'OverFast API em rate limit temporário.'
          : 'OverFast API indisponível no momento.',
      });
    }

    const parsed = OverFastPlayerSummarySchema.safeParse(res.data);
    if (!parsed.success) {
      return PlayerScoutingProfileSchema.parse({
        game: 'overwatch',
        playerKey,
        displayName,
        visibility: 'unavailable',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: 'Formato inesperado retornado pela OverFast API.',
      });
    }

    if (parsed.data.privacy === 'private') {
      return PlayerScoutingProfileSchema.parse({
        game: 'overwatch',
        playerKey,
        displayName: parsed.data.username ?? displayName,
        visibility: 'private',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: 'Perfil configurado como privado pelo jogador.',
      });
    }

    return PlayerScoutingProfileSchema.parse({
      game: 'overwatch',
      playerKey,
      displayName: parsed.data.username ?? displayName,
      visibility: 'public',
      rankLabel: extractBestRank(parsed.data),
      winRate: null,
      topHeroes: [],
      fromCache: res.fromCache,
      fetchedAt: Date.now(),
      note: res.isStale ? 'Dados em cache (API em cooldown).' : undefined,
    });
  }

  async fetchHeroesCatalog() {
    const res = await this.httpCache.getJson<unknown>({
      cacheKey: 'overfast:catalog:heroes',
      provider: 'overfast',
      url: `${OVERFAST_BASE_URL}/heroes`,
      ttlMs: CATALOG_TTL_MS,
    });
    if (!res.ok) return null;
    const parsed = z.array(OverFastHeroListItemSchema).safeParse(res.data);
    return parsed.success ? parsed.data : null;
  }

  async fetchMapsCatalog() {
    const res = await this.httpCache.getJson<unknown>({
      cacheKey: 'overfast:catalog:maps',
      provider: 'overfast',
      url: `${OVERFAST_BASE_URL}/maps`,
      ttlMs: CATALOG_TTL_MS,
    });
    if (!res.ok) return null;
    const parsed = z.array(OverFastMapListItemSchema).safeParse(res.data);
    return parsed.success ? parsed.data : null;
  }
}
