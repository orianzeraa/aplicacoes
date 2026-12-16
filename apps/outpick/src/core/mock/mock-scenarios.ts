import type { GameId } from '../../shared/schemas/common.schema';

export interface MockPlayerPreset {
  playerKey: string;
  displayName: string;
  heroId: string;
  isLocal?: boolean;
}

export interface MockScenario {
  id: string;
  name: string;
  description: string;
  game: GameId;
  mapId: string;
  mode: string;
  gameType: string;
  teamSize: 5 | 6;
  bannedHeroIds: string[];
  allies: MockPlayerPreset[];
  enemies: MockPlayerPreset[];
}

export const MOCK_SCENARIOS: MockScenario[] = [
  {
    id: 'mr-air-threat-gamma',
    name: 'Marvel Rivals — Ameaca Aerea + Gamma Charge',
    description:
      'Inimigos com Iron Man + Storm + Hulk e seu time sem hitscan, testando alerta aereo e counter de Hela/Punisher.',
    game: 'marvel-rivals',
    mapId: 'spider-islands',
    mode: 'convoy',
    gameType: 'Competitive',
    teamSize: 6,
    bannedHeroIds: ['wolverine'],
    allies: [
      { playerKey: 'ally-1', displayName: 'Voce', heroId: 'scarlet-witch', isLocal: true },
      { playerKey: 'ally-2', displayName: 'VanguardBR', heroId: 'doctor-strange' },
      { playerKey: 'ally-3', displayName: 'WallMaster', heroId: 'groot' },
      { playerKey: 'ally-4', displayName: 'FlankKing', heroId: 'spider-man' },
      { playerKey: 'ally-5', displayName: 'CuraFina', heroId: 'cloak-and-dagger' },
      { playerKey: 'ally-6', displayName: 'LokiTrick', heroId: 'loki' },
    ],
    enemies: [
      { playerKey: 'enemy-1', displayName: 'StarkMain', heroId: 'iron-man' },
      { playerKey: 'enemy-2', displayName: 'OroroX', heroId: 'storm' },
      { playerKey: 'enemy-3', displayName: 'BannerRage', heroId: 'hulk' },
      { playerKey: 'enemy-4', displayName: 'MagShield', heroId: 'magneto' },
      { playerKey: 'enemy-5', displayName: 'LunaIce', heroId: 'luna-snow' },
      { playerKey: 'enemy-6', displayName: 'MantisSleep', heroId: 'mantis' },
    ],
  },
  {
    id: 'mr-heavy-dive',
    name: 'Marvel Rivals — Dive Pesado contra Suportes Imoveis',
    description:
      'Inimigos com Venom + Hulk + Spider-Man pressionando Luna Snow e Adam Warlock sem anti-dive.',
    game: 'marvel-rivals',
    mapId: 'shin-shibuya',
    mode: 'convergence',
    gameType: 'Competitive',
    teamSize: 6,
    bannedHeroIds: ['hela', 'storm'],
    allies: [
      { playerKey: 'ally-1', displayName: 'Voce', heroId: 'iron-man', isLocal: true },
      { playerKey: 'ally-2', displayName: 'ShieldGuy', heroId: 'doctor-strange' },
      { playerKey: 'ally-3', displayName: 'TreeTank', heroId: 'groot' },
      { playerKey: 'ally-4', displayName: 'BuckyMain', heroId: 'the-punisher' },
      { playerKey: 'ally-5', displayName: 'LunaStar', heroId: 'luna-snow' },
      { playerKey: 'ally-6', displayName: 'SoulBond', heroId: 'adam-warlock' },
    ],
    enemies: [
      { playerKey: 'enemy-1', displayName: 'Symbiote99', heroId: 'venom' },
      { playerKey: 'enemy-2', displayName: 'SmashTank', heroId: 'hulk' },
      { playerKey: 'enemy-3', displayName: 'WebSlinger', heroId: 'spider-man' },
      { playerKey: 'enemy-4', displayName: 'LoganClaw', heroId: 'wolverine' },
      { playerKey: 'enemy-5', displayName: 'MantisFast', heroId: 'mantis' },
      { playerKey: 'enemy-6', displayName: 'RocketJet', heroId: 'rocket-raccoon' },
    ],
  },
  {
    id: 'ow-pharmercy-ilios',
    name: 'Overwatch — Pharmercy em Ilios (5v5)',
    description:
      'Pharah + Mercy + Echo no time inimigo contra composicao Brawl sem hitscan em Ilios.',
    game: 'overwatch',
    mapId: 'ilios',
    mode: 'control',
    gameType: 'RANKED',
    teamSize: 5,
    bannedHeroIds: [],
    allies: [
      { playerKey: 'Voce#1337', displayName: 'Voce', heroId: 'reaper', isLocal: true },
      { playerKey: 'ReinHammer#2210', displayName: 'ReinHammer', heroId: 'reinhardt' },
      { playerKey: 'GenjiBlade#4401', displayName: 'GenjiBlade', heroId: 'genji' },
      { playerKey: 'LucioFrog#7788', displayName: 'LucioFrog', heroId: 'lucio' },
      { playerKey: 'BrigShield#9012', displayName: 'BrigShield', heroId: 'brigitte' },
    ],
    enemies: [
      { playerKey: 'SkyRocket#1010', displayName: 'SkyRocket', heroId: 'pharah' },
      { playerKey: 'EchoCopy#2020', displayName: 'EchoCopy', heroId: 'echo' },
      { playerKey: 'DvaBoost#3030', displayName: 'DvaBoost', heroId: 'dva' },
      { playerKey: 'MercyPocket#4040', displayName: 'MercyPocket', heroId: 'mercy' },
      { playerKey: 'KirikoFox#5050', displayName: 'KirikoFox', heroId: 'kiriko' },
    ],
  },
  {
    id: 'ow-dive-gibraltar',
    name: 'Overwatch — Dive em Watchpoint: Gibraltar (5v5)',
    description:
      'Winston + Tracer + Genji inimigos atacando Ana sem guarda-costas em mapa de high ground.',
    game: 'overwatch',
    mapId: 'watchpoint-gibraltar',
    mode: 'escort',
    gameType: 'RANKED',
    teamSize: 5,
    bannedHeroIds: [],
    allies: [
      { playerKey: 'Voce#1337', displayName: 'Voce', heroId: 'widowmaker', isLocal: true },
      { playerKey: 'SigmaRock#1111', displayName: 'SigmaRock', heroId: 'sigma' },
      { playerKey: 'AsheBob#2222', displayName: 'AsheBob', heroId: 'ashe' },
      { playerKey: 'AnaSleep#3333', displayName: 'AnaSleep', heroId: 'ana' },
      { playerKey: 'MercyBeam#4444', displayName: 'MercyBeam', heroId: 'mercy' },
    ],
    enemies: [
      { playerKey: 'WintonJump#5555', displayName: 'WintonJump', heroId: 'winston' },
      { playerKey: 'BlinkPulse#6666', displayName: 'BlinkPulse', heroId: 'tracer' },
      { playerKey: 'DragonDash#7777', displayName: 'DragonDash', heroId: 'genji' },
      { playerKey: 'KiriSuzu#8888', displayName: 'KiriSuzu', heroId: 'kiriko' },
      { playerKey: 'LucioSpeed#9999', displayName: 'LucioSpeed', heroId: 'lucio' },
    ],
  },
];
