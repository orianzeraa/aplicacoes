import { z } from 'zod';
import { GameIdSchema } from './common.schema';

export const PlayerTopHeroStatSchema = z.object({
  heroId: z.string(),
  heroName: z.string(),
  winRate: z.number().min(0).max(100).nullable(),
  playTimeMinutes: z.number().nonnegative().nullable(),
});

export const PlayerScoutingProfileSchema = z.object({
  game: GameIdSchema,
  playerKey: z.string(),
  displayName: z.string(),
  visibility: z.enum(['public', 'private', 'unavailable']),
  rankLabel: z.string().nullable().default(null),
  winRate: z.number().min(0).max(100).nullable().default(null),
  topHeroes: z.array(PlayerTopHeroStatSchema).default([]),
  fromCache: z.boolean().default(false),
  fetchedAt: z.number().int(),
  note: z.string().optional(),
});
export type PlayerScoutingProfile = z.infer<typeof PlayerScoutingProfileSchema>;
