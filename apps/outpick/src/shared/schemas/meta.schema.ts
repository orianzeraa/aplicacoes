import { z } from 'zod';
import {
  ArchetypeSchema,
  GameIdSchema,
  HeroRoleSchema,
  MetaTierSchema,
  TacticalTagSchema,
} from './common.schema';

export const HeroSynergyLinkSchema = z.object({
  heroId: z.string().min(1),
  bonus: z.number().min(1).max(30),
  reason: z.string().min(3).max(64),
});
export type HeroSynergyLink = z.infer<typeof HeroSynergyLinkSchema>;

export const HeroMetaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Apelidos PT/EN usados para busca na UI (ex: "Homem de Ferro", "Doutor Estranho", "Winton") */
  aliases: z.array(z.string().min(1)).default([]),
  gepIds: z.array(z.string()).default([]),
  gepNames: z.array(z.string()).default([]),
  role: HeroRoleSchema,
  archetypes: z.array(ArchetypeSchema).min(1),
  tags: z.array(TacticalTagSchema).default([]),
  tier: MetaTierSchema,
  metaScore: z.number().min(0).max(100),
  stats: z.object({
    winRate: z.number().min(0).max(100),
    pickRate: z.number().min(0).max(100),
    banRate: z.number().min(0).max(100).default(0),
  }),
  synergiesWith: z.array(HeroSynergyLinkSchema).default([]),
});
export type HeroMeta = z.infer<typeof HeroMetaSchema>;

export const MapTraitSchema = z.enum([
  'high-ground-dominant',
  'long-sightlines',
  'tight-chokes',
  'open-skybox',
  'environmental-hazards',
  'flank-heavy',
]);
export type MapTrait = z.infer<typeof MapTraitSchema>;

export const MapModeSchema = z.enum([
  'convoy',
  'convergence',
  'domination',
  'escort',
  'hybrid',
  'control',
  'push',
  'flashpoint',
  'clash',
]);
export type MapMode = z.infer<typeof MapModeSchema>;

export const MapMetaSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  gepIds: z.array(z.string()).default([]),
  gepNames: z.array(z.string()).default([]),
  mode: MapModeSchema,
  traits: z.array(MapTraitSchema).min(1),
  favoredArchetypes: z.array(ArchetypeSchema).default([]),
  heroWinRates: z.record(z.string(), z.number().min(0).max(100)).default({}),
});
export type MapMeta = z.infer<typeof MapMetaSchema>;

export const CounterEntrySchema = z.object({
  heroId: z.string().min(1),
  targetHeroId: z.string().min(1),
  advantage: z.number().min(-100).max(100),
  reason: z.string().min(3).max(64),
});
export type CounterEntry = z.infer<typeof CounterEntrySchema>;

export const TeamUpSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  anchorHeroId: z.string().min(1),
  beneficiaryHeroIds: z.array(z.string().min(1)).min(1),
  synergyBonus: z.number().min(5).max(40),
  tier: MetaTierSchema,
  summary: z.string().min(3).max(80),
});
export type TeamUpMeta = z.infer<typeof TeamUpSchema>;

export const HeroesDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  heroes: z.array(HeroMetaSchema).min(1),
});
export type HeroesDataset = z.infer<typeof HeroesDatasetSchema>;

export const MapsDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  maps: z.array(MapMetaSchema).min(1),
});
export type MapsDataset = z.infer<typeof MapsDatasetSchema>;

export const CountersDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  matchups: z.array(CounterEntrySchema),
});
export type CountersDataset = z.infer<typeof CountersDatasetSchema>;

export const TeamUpsDatasetSchema = z.object({
  game: z.literal('marvel-rivals'),
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  teamUps: z.array(TeamUpSchema),
});
export type TeamUpsDataset = z.infer<typeof TeamUpsDatasetSchema>;

export interface GameMetaBundle {
  game: z.infer<typeof GameIdSchema>;
  patch: string;
  updatedAt: string;
  heroes: HeroMeta[];
  maps: MapMeta[];
  counters: CounterEntry[];
  teamUps: TeamUpMeta[];
}
