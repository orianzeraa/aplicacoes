import { z } from 'zod';

export const GameIdSchema = z.enum(['marvel-rivals', 'overwatch']);
export type GameId = z.infer<typeof GameIdSchema>;

export const MarvelRivalsRoleSchema = z.enum(['vanguard', 'duelist', 'strategist']);
export type MarvelRivalsRole = z.infer<typeof MarvelRivalsRoleSchema>;

export const OverwatchRoleSchema = z.enum(['tank', 'damage', 'support']);
export type OverwatchRole = z.infer<typeof OverwatchRoleSchema>;

export const HeroRoleSchema = z.union([MarvelRivalsRoleSchema, OverwatchRoleSchema]);
export type HeroRole = z.infer<typeof HeroRoleSchema>;

export const ArchetypeSchema = z.enum(['dive', 'brawl', 'poke', 'hybrid']);
export type Archetype = z.infer<typeof ArchetypeSchema>;

export const MetaTierSchema = z.enum(['S', 'A', 'B', 'C', 'D']);
export type MetaTier = z.infer<typeof MetaTierSchema>;

export const ProficiencySchema = z.enum(['main', 'comfortable', 'learning']);
export type Proficiency = z.infer<typeof ProficiencySchema>;

export const MatchOutcomeSchema = z.enum(['victory', 'defeat', 'draw', 'abandoned', 'unknown']);
export type MatchOutcome = z.infer<typeof MatchOutcomeSchema>;

export const QueueTypeSchema = z.enum(['role_queue', 'open_queue', 'unknown']);
export type QueueType = z.infer<typeof QueueTypeSchema>;

export const TacticalTagSchema = z.enum([
  'flier',
  'hitscan',
  'dive',
  'anti-dive',
  'shield-tank',
  'shield-breaker',
  'tank-buster',
  'immobile-support',
  'burst-heal',
  'cleanse',
  'sniper',
  'high-ground-control',
  'cc-heavy',
]);
export type TacticalTag = z.infer<typeof TacticalTagSchema>;
