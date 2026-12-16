import { z } from 'zod';
import {
  PlayerScoutingProfileSchema,
  type PlayerScoutingProfile,
} from '../../shared/schemas/external-api.schema';
import type { HttpCacheClient } from './http-cache.client';

const MARVEL_RIVALS_API_BASE = 'https://marvelrivalsapi.com/api/v1';
const PROFILE_TTL_MS = 30 * 60 * 1000; // 30 minutos
const PRIVATE_PROFILE_TTL_MS = 10 * 60 * 1000; // 10 minutos
const HERO_STATS_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

const MarvelRivalsHeroEntrySchema = z.object({
  hero_id: z.coerce.string().optional(),
  hero_name: z.string(),
  matches: z.coerce.number().nonnegative().optional(),
  wins: z.coerce.number().nonnegative().optional(),
  play_time: z.coerce.number().nonnegative().optional(),
});

const MarvelRivalsPlayerResponseSchema = z.object({
  name: z.string().optional(),
  uid: z.coerce.string().optional(),
  isPrivate: z.boolean().optional(),
  is_private: z.boolean().optional(),
  player: z
    .object({
      name: z.string().optional(),
      rank: z
        .object({
          rank: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
  overall_stats: z
    .object({
      total_matches: z.coerce.number().nonnegative().optional(),
      total_wins: z.coerce.number().nonnegative().optional(),
    })
    .optional(),
  heroes_ranked: z.array(MarvelRivalsHeroEntrySchema).optional(),
  heroes_unranked: z.array(MarvelRivalsHeroEntrySchema).optional(),
});

function isHiddenPlayerName(name: string): boolean {
  const trimmed = name.trim();
  return (
    trimmed === '' ||
    /^\*+$/.test(trimmed) ||
    trimmed.toLowerCase() === 'jogador oculto'
  );
}

/**
 * Cliente da MarvelRivalsAPI (`x-api-key` opcional) com cache SQLite TTL,
 * respeito a nomes ocultos (`*****` no Diamante 3+) e fallback 100% offline.
 */
export class MarvelRivalsApiService {
  constructor(
    private readonly httpCache: HttpCacheClient,
    private readonly getApiKey: () => string | null,
  ) {}

  async getPlayerProfile(playerKey: string, displayName: string): Promise<PlayerScoutingProfile> {
    // Conformidade NetEase: jogadores com nome oculto não sofrem consulta externa
    if (isHiddenPlayerName(displayName)) {
      return PlayerScoutingProfileSchema.parse({
        game: 'marvel-rivals',
        playerKey,
        displayName,
        visibility: 'private',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: false,
        fetchedAt: Date.now(),
        note: 'Jogador com nome oculto na partida.',
      });
    }

    const apiKey = this.getApiKey()?.trim() || null;
    if (!apiKey) {
      return PlayerScoutingProfileSchema.parse({
        game: 'marvel-rivals',
        playerKey,
        displayName,
        visibility: 'unavailable',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: false,
        fetchedAt: Date.now(),
        note: 'Informe uma MarvelRivalsAPI key em Configurações para habilitar scouting online.',
      });
    }

    const lookupId = playerKey.trim() || displayName.trim();
    const cacheKey = `mrapi:player:${lookupId}`;
    const url = `${MARVEL_RIVALS_API_BASE}/player/${encodeURIComponent(lookupId)}`;

    const res = await this.httpCache.getJson<unknown>({
      cacheKey,
      provider: 'marvel-rivals-api',
      url,
      headers: { 'x-api-key': apiKey },
      ttlMs: PROFILE_TTL_MS,
      negativeTtlMs: PRIVATE_PROFILE_TTL_MS,
    });

    if (!res.ok) {
      if (res.status === 403 || res.status === 404) {
        return PlayerScoutingProfileSchema.parse({
          game: 'marvel-rivals',
          playerKey,
          displayName,
          visibility: 'private',
          rankLabel: null,
          winRate: null,
          topHeroes: [],
          fromCache: res.fromCache,
          fetchedAt: Date.now(),
          note: 'Perfil privado ou não encontrado na MarvelRivalsAPI.',
        });
      }

      return PlayerScoutingProfileSchema.parse({
        game: 'marvel-rivals',
        playerKey,
        displayName,
        visibility: 'unavailable',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: res.rateLimited
          ? 'MarvelRivalsAPI em rate limit temporário.'
          : 'MarvelRivalsAPI indisponível no momento.',
      });
    }

    const parsed = MarvelRivalsPlayerResponseSchema.safeParse(res.data);
    if (!parsed.success) {
      return PlayerScoutingProfileSchema.parse({
        game: 'marvel-rivals',
        playerKey,
        displayName,
        visibility: 'unavailable',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: 'Resposta inesperada da MarvelRivalsAPI.',
      });
    }

    const payload = parsed.data;
    if (payload.isPrivate || payload.is_private) {
      return PlayerScoutingProfileSchema.parse({
        game: 'marvel-rivals',
        playerKey,
        displayName: payload.player?.name ?? payload.name ?? displayName,
        visibility: 'private',
        rankLabel: null,
        winRate: null,
        topHeroes: [],
        fromCache: res.fromCache,
        fetchedAt: Date.now(),
        note: 'Perfil configurado como privado.',
      });
    }

    const totalMatches = payload.overall_stats?.total_matches ?? 0;
    const totalWins = payload.overall_stats?.total_wins ?? 0;
    const winRate =
      totalMatches > 0 ? Math.round((totalWins / totalMatches) * 1000) / 10 : null;

    const rawHeroes = payload.heroes_ranked ?? payload.heroes_unranked ?? [];
    const topHeroes = [...rawHeroes]
      .sort((a, b) => (b.matches ?? 0) - (a.matches ?? 0))
      .slice(0, 3)
      .map((h) => ({
        heroId: h.hero_id ?? h.hero_name.toLowerCase().replace(/\s+/g, '-'),
        heroName: h.hero_name,
        winRate:
          h.matches && h.matches > 0 && typeof h.wins === 'number'
            ? Math.round((h.wins / h.matches) * 1000) / 10
            : null,
        playTimeMinutes:
          typeof h.play_time === 'number' ? Math.round(h.play_time / 60) : null,
      }));

    return PlayerScoutingProfileSchema.parse({
      game: 'marvel-rivals',
      playerKey,
      displayName: payload.player?.name ?? payload.name ?? displayName,
      visibility: 'public',
      rankLabel: payload.player?.rank?.rank ?? null,
      winRate,
      topHeroes,
      fromCache: res.fromCache,
      fetchedAt: Date.now(),
      note: res.isStale ? 'Dados em cache (API em cooldown).' : undefined,
    });
  }

  async fetchHeroCatalog() {
    const apiKey = this.getApiKey()?.trim() || null;
    if (!apiKey) return null;

    const res = await this.httpCache.getJson<unknown>({
      cacheKey: 'mrapi:catalog:heroes',
      provider: 'marvel-rivals-api',
      url: `${MARVEL_RIVALS_API_BASE}/heroes`,
      headers: { 'x-api-key': apiKey },
      ttlMs: HERO_STATS_TTL_MS,
    });

    return res.ok ? res.data : null;
  }
}
