import type { GameId } from '../schemas/common.schema';

export interface MockScenarioSummary {
  id: string;
  name: string;
  description: string;
  game: GameId;
  mapId: string;
  mode: string;
  teamSize: 5 | 6;
}

export const MOCK_SCENARIO_SUMMARIES: readonly MockScenarioSummary[] = [
  {
    id: 'mr-air-threat-gamma',
    name: 'Ameaça Aérea + Gamma Charge',
    description: 'Iron Man + Storm + Hulk inimigos contra time sem hitscan em Spider-Islands.',
    game: 'marvel-rivals',
    mapId: 'spider-islands',
    mode: 'convoy',
    teamSize: 6,
  },
  {
    id: 'mr-heavy-dive',
    name: 'Dive Pesado vs Suportes Imóveis',
    description: 'Venom + Hulk + Spider-Man pressionando Luna Snow e Adam Warlock sem anti-dive.',
    game: 'marvel-rivals',
    mapId: 'shin-shibuya',
    mode: 'convergence',
    teamSize: 6,
  },
  {
    id: 'ow-pharmercy-ilios',
    name: 'Pharmercy em Ilios (5v5)',
    description: 'Pharah + Mercy + Echo contra composição Brawl sem hitscan em Ilios.',
    game: 'overwatch',
    mapId: 'ilios',
    mode: 'control',
    teamSize: 5,
  },
  {
    id: 'ow-dive-gibraltar',
    name: 'Dive em Watchpoint: Gibraltar (5v5)',
    description: 'Winston + Tracer + Genji inimigos atacando Ana sem peel em mapa de high ground.',
    game: 'overwatch',
    mapId: 'watchpoint-gibraltar',
    mode: 'escort',
    teamSize: 5,
  },
];
