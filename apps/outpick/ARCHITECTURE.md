# Outpick — Arquitetura e Contratos Técnicos (Fase 0)

> **Aplicação:** Outpick — Assistente Tático em Tempo Real para **Marvel Rivals** e **Overwatch**  
> **Localização no repositório:** `apps/outpick/`  
> **Runtime alvo:** Overwolf Electron (`@overwolf/ow-electron`) para Windows, com suporte a Electron padrão (`electron`) + Simulador GEP em desenvolvimento cross-platform.

---

## 0. Princípios Inegociáveis de Conformidade (Anti-Cheat & ToS)

Para garantir 100% de conformidade com **Overwolf App Policy**, **NetEase Anti-Cheat** (Marvel Rivals) e **Blizzard Defense Matrix** (Overwatch):

1. **Fonte exclusiva de telemetria ao vivo:** 100% dos eventos de partida entram pelo **Overwolf Game Events Provider (GEP)** oficial (ou pelo `MockGepProvider` em desenvolvimento).
2. **Proibições arquiteturais (hard-enforced):**
   - Nenhuma leitura/escrita de memória RAM de processos de jogos.
   - Nenhuma injeção de DLL fora dos pacotes oficiais assinados do `ow-electron` (`gep` e `overlay`).
   - Nenhum OCR/captura de tela, sniffing de pacotes ou automação de input (auto-pick / auto-ban / macros).
   - **Zero rastreamento de ultimate inimiga:** mesmo que algum campo relacionado a `ult_charge` exista em payloads do GEP (no Marvel Rivals o GEP envia `ult_charge` apenas para aliados), o schema Zod do Outpick **descarta/ignora `ult_charge` por padrão** e não existe nenhum estimador, contador ou timer de ultimate de adversários em nenhum módulo do projeto.
3. **Privacidade e integridade competitiva:**
   - Nomes ocultos (`*****` no modo Competitivo Diamante 3+ ou Streamer Mode do Marvel Rivals) são preservados sem tentativa de de-anonimização.
   - Perfis privados em APIs externas (OverFast API / MarvelRivalsAPI) retornam um estado tipado `{ visibility: 'private' }` e exibem um card neutro (`Perfil Privado`) sem erros ou quebra de layout.
   - Nenhuma estatística confidencial de dano/cura de adversários é exposta além do que o placar oficial e o GEP já disponibilizam publicamente.

---

## 1. Visão Geral da Arquitetura e Árvore de Arquivos

### 1.1 Diagrama de Processos e Fluxo de Dados

```mermaid
flowchart LR
  subgraph GEP_Layer["Fonte de Eventos (Alternável via ENV)"]
    OW_GEP["OverwolfGepProvider\n(ow-electron GEP)"]
    MOCK_GEP["MockGepProvider\n(Dev Simulator)"]
  end

  subgraph Core["Núcleo Agnóstico (src/core/)"]
    ADAPTER_MR["MarvelRivalsAdapter\n(Game ID 24890)"]
    ADAPTER_OW["OverwatchAdapter\n(Game ID 10844)"]
    BUS["GameEventBus\n(Eventos Normalizados + Zod)"]
    ENGINE["RecommendationEngine\n(< 10ms determinístico)"]
    RULES["TacticalAlertEngine\n& SwapDetector"]
  end

  subgraph Main["Processo Main (Node.js / SQLite)"]
    STORE_M["MatchSessionManager"]
    DB["SQLite (better-sqlite3)\nWAL Mode + TTL Cache"]
    API["ExternalApiService\nOverFast & MarvelRivalsAPI"]
    WIN["WindowManager\nDashboard + Overlay + Hotkeys"]
  end

  subgraph Preload["Preload Seguro (contextIsolation: true)"]
    BRIDGE["window.outpick API\n(IPC Estritamente Tipado)"]
  end

  subgraph Renderer["Renderer (React 19 + Zustand + Tailwind)"]
    DASH["/dashboard\n(Segundo Monitor)"]
    OVL["/overlay\n(Transparente / Click-Through)"]
  end

  OW_GEP --> ADAPTER_MR
  OW_GEP --> ADAPTER_OW
  MOCK_GEP --> ADAPTER_MR
  MOCK_GEP --> ADAPTER_OW

  ADAPTER_MR --> BUS
  ADAPTER_OW --> BUS

  BUS --> STORE_M
  STORE_M --> ENGINE
  STORE_M --> RULES
  STORE_M --> DB
  STORE_M --> API
  API --> DB

  ENGINE --> WIN
  RULES --> WIN
  WIN --> BRIDGE
  BRIDGE --> DASH
  BRIDGE --> OVL
```

### 1.2 Árvore de Arquivos Completa (`apps/outpick/`)

```text
apps/outpick/
├── ARCHITECTURE.md                         # Este documento (contratos da Fase 0)
├── README.md                               # Guia de instalação, dev, testes e build
├── .env.example                            # Variáveis de ambiente documentadas (sem segredos)
├── package.json                            # Scripts, dependências e bloco "overwolf": { "packages": ["gep", "overlay"] }
├── tsconfig.json                           # Base TS strict
├── tsconfig.node.json                      # Main + Preload + Core + Tests
├── tsconfig.web.json                       # Renderer (React 19 + Vite)
├── vite.config.ts                          # Build multi-entry do Renderer (/dashboard e /overlay)
├── vitest.config.ts                        # Configuração de testes unitários e integração
├── eslint.config.js                        # Regras ESLint + TypeScript strict + React Hooks
├── tailwind.config.ts                      # Tema dark e-sports (#0B0E14 / #131823)
├── postcss.config.js
├── electron-builder.ow.yml                 # Configuração de empacotamento Windows (ow-electron-builder)
│
├── data/
│   └── meta/
│       ├── marvel-rivals/
│       │   ├── heroes.json                 # >= 15 heróis reais (Vanguard/Duelist/Strategist), tags, counters, meta tier
│       │   ├── maps.json                   # >= 6 mapas reais (Convoy/Convergence/Domination) + winrates por herói
│       │   ├── team-ups.json               # Âncoras, beneficiados, bônus de sinergia e patch
│       │   └── counters.json               # Matriz de matchups com score e tags curtas explicáveis
│       └── overwatch/
│           ├── heroes.json                 # >= 15 heróis reais (Tank/Damage/Support), arquétipos (Dive/Brawl/Poke)
│           ├── maps.json                   # >= 6 mapas reais (Escort/Hybrid/Control/Push/Flashpoint/Clash) + geometria
│           └── counters.json               # Matriz de matchups e sinergias com tags explicáveis
│
├── src/
│   ├── shared/                             # Tipos, constantes e schemas Zod usados em Main, Preload e Renderer
│   │   ├── ipc/
│   │   │   ├── channels.ts                 # Enum/constantes de todos os canais IPC nomeados
│   │   │   └── contracts.ts                # Interfaces request/response/push tipadas do preload bridge
│   │   ├── schemas/
│   │   │   ├── common.schema.ts            # GameId, Role, Proficiency, Archetype, MatchOutcome
│   │   │   ├── gep.schema.ts               # Schemas Zod de payloads brutos GEP (MR + OW) e eventos normalizados
│   │   │   ├── meta.schema.ts              # Schemas Zod para data/meta/*.json (heróis, mapas, counters, team-ups)
│   │   │   ├── engine.schema.ts            # ScoringWeights, HeroRecommendation, TacticalAlert, SwapHighlight, BanSuggestion
│   │   │   ├── settings.schema.ts          # UserSettings, HotkeyConfig, OverlayLayout, HeroPoolEntry
│   │   │   └── external-api.schema.ts      # Schemas Zod para respostas OverFast API e MarvelRivalsAPI (incl. Perfil Privado)
│   │   └── types/
│   │       └── state.ts                    # Snapshot completo de estado sincronizado via IPC (AppStateSnapshot)
│   │
│   ├── core/                               # Núcleo 100% puro e testável (zero dependência de Electron/DOM)
│   │   ├── bus/
│   │   │   └── game-event-bus.ts           # EventEmitter tipado com validação Zod e snapshot diffing
│   │   ├── adapters/
│   │   │   ├── game-adapter.interface.ts   # Contrato GameAdapter + IGepProvider
│   │   │   ├── marvel-rivals/
│   │   │   │   ├── marvel-rivals.adapter.ts
│   │   │   │   ├── marvel-rivals.constants.ts  # Game ID 24890, mapeamento de IDs/nomes de heróis e mapas
│   │   │   │   └── marvel-rivals.teamups.ts    # Avaliador de Team-Ups ativos e potenciais
│   │   │   └── overwatch/
│   │   │       ├── overwatch.adapter.ts
│   │   │       ├── overwatch.constants.ts      # Game ID 10844, tabelas oficiais de map_id, game_mode e hero_id
│   │   │       └── overwatch.archetypes.ts     # Detector de arquétipo (Dive / Brawl / Poke) e afinidade de mapa
│   │   ├── engine/
│   │   │   ├── recommendation.engine.ts    # ScoringEngine determinístico (< 10ms) com fórmula ponderada
│   │   │   ├── tactical-alerts.engine.ts   # Rule Engine (ameaça aérea, anti-dive, escudo/tank, burst heal/cleanse)
│   │   │   ├── swap-detector.ts            # Diff de roster inimigo com destaque de impacto na recomendação #1
│   │   │   ├── ban-recommender.ts          # Sugestão de bans (Marvel Rivals Competitivo: patch + mapa + Hero Pool)
│   │   │   └── meta-loader.ts              # Carregamento e validação estrita via Zod de data/meta/*.json
│   │   └── mock/
│   │       ├── mock-gep.provider.ts        # Implementa IGepProvider emitindo exatamente o formato GEP bruto
│   │       └── mock-scenarios.ts           # Presets de cenários táticos (ex: Pharah+Mercy, Heavy Dive, Iron Man+Hulk)
│   │
│   ├── main/                               # Processo principal Electron / ow-electron
│   │   ├── index.ts                        # Bootstrap do app, single-instance lock, shutdown limpo
│   │   ├── config/
│   │   │   └── env.ts                      # Leitura tipada de OUTPICK_RUNTIME, OUTPICK_GEP_MODE, chaves opcionais
│   │   ├── windows/
│   │   │   ├── window-manager.ts           # Gerencia Main Window (/dashboard) e Overlay Window (/overlay)
│   │   │   ├── overlay-controller.ts       # Click-through (setIgnoreMouseEvents), opacidade, suporte ow-electron overlay
│   │   │   └── hotkey-manager.ts           # Registro/atualização de globalShortcut (Alt+X, Alt+I, configuráveis)
│   │   ├── gep/
│   │   │   ├── overwolf-gep.provider.ts    # Integração oficial com app.overwolf.packages.gep (setRequiredFeatures)
│   │   │   └── session-manager.ts          # Orquestra GameEventBus -> Engine -> SQLite -> Throttled IPC push
│   │   ├── db/
│   │   │   ├── sqlite.client.ts            # Conexão better-sqlite3 (WAL, foreign_keys=ON, busy_timeout)
│   │   │   ├── migrations.ts               # Runner de migrações versionadas (schema_migrations)
│   │   │   └── repositories/
│   │   │       ├── settings.repo.ts        # user_settings
│   │   │       ├── hero-pool.repo.ts       # user_hero_pool
│   │   │       ├── matches.repo.ts         # matches + match_snapshots + estatísticas pessoais de WR/matchups
│   │   │       └── api-cache.repo.ts       # api_cache (get/set/prune por TTL)
│   │   ├── services/
│   │   │   ├── http-cache.client.ts        # Fetch com timeout, backoff 429/503 e leitura/escrita em api_cache
│   │   │   ├── overfast.service.ts         # Cliente OverFast API (perfis, heróis, mapas) + fallback offline
│   │   │   └── marvel-rivals-api.service.ts# Cliente MarvelRivalsAPI (x-api-key opcional) + fallback offline
│   │   └── ipc/
│   │       └── register-handlers.ts        # Registra todos os ipcMain.handle validando payloads com Zod
│   │
│   ├── preload/
│   │   └── index.ts                        # contextBridge.exposeInMainWorld('outpick', ...) 100% tipado
│   │
│   └── renderer/                           # Frontend React 19 + Vite + Tailwind + Zustand
│       ├── index.html                      # Entrypoint Dashboard
│       ├── overlay.html                    # Entrypoint Overlay (fundo transparente, mínimo bundle)
│       ├── styles/
│       │   └── globals.css                 # Tokens de design e-sports, scrollbar, utilitários overlay
│       ├── store/
│       │   └── use-outpick.store.ts        # Store Zustand sincronizada via IPC com seletores granulares
│       ├── components/
│       │   ├── ui/                         # Primitivos leves (Badge, Card, Button, Select, RoleIcon, HeroAvatar)
│       │   ├── match/                      # TeamRosterCard, RecommendationCard, TacticalAlertsBar, SwapBanner, BanPanel
│       │   └── scouting/                   # PlayerProfileBadge (suporte elegante a "Perfil Privado")
│       ├── dashboard/
│       │   ├── main.tsx
│       │   ├── DashboardApp.tsx            # Layout sidebar + navegação das 5 abas
│       │   └── pages/
│       │       ├── LiveMatchPage.tsx       # 1. Home / Partida Ao Vivo + Scouting
│       │       ├── SimulatorPage.tsx       # 2. Simulador GEP (Dev) / Counter Picker Manual
│       │       ├── MetaTierListPage.tsx    # 3. Meta & Tier List filtrável
│       │       ├── HeroPoolHistoryPage.tsx # 4. Minha Hero Pool + Histórico & Piores Matchups (SQLite)
│       │       └── SettingsPage.tsx        # 5. Hotkeys, Overlay, API Keys opcionais e Pesos do Motor
│       └── overlay/
│           ├── main.tsx
│           ├── OverlayApp.tsx              # Container transparente, modo interativo vs click-through, drag layout
│           └── widgets/
│               ├── QuickCounterWidget.tsx  # Top 3 + 1 tag de justificativa (React.memo)
│               ├── EnemySwapToast.tsx      # Alerta discreto de 5s ao detectar troca inimiga
│               └── CompHealthWidget.tsx    # Badges minimalistas de Team-Ups / fraquezas críticas
│
└── tests/
    ├── unit/
    │   ├── recommendation.engine.test.ts   # Fórmula ponderada, filtros de função, Hero Pool, performance (<10ms)
    │   ├── marvel-rivals.adapter.test.ts   # Parsing GEP real, re-index roster_xx, Team-Ups, nomes ***** e bans
    │   ├── overwatch.adapter.test.ts       # Parsing GEP real, IDs numéricos, filtro de deployables, arquétipos
    │   ├── tactical-alerts.test.ts         # Regras de ameaça aérea, anti-dive, escudo/tank, burst heal/cleanse
    │   ├── swap-detector.test.ts           # Detecção de trocas e recalculo do Top 1
    │   └── sqlite.repositories.test.ts     # Migrações, CRUD, estatísticas pessoais e expiração TTL do api_cache
    └── integration/
        └── mock-match-flow.test.ts         # Fluxo completo MockGepProvider -> Bus -> Engine -> SQLite
```

---

## 2. Mapeamento de Eventos do Overwolf GEP

### 2.1 Contrato de Integração `ow-electron`

No `package.json`:
```json
{
  "productName": "Outpick",
  "overwolf": {
    "packages": ["gep", "overlay"]
  }
}
```

O `OverwolfGepProvider` escuta `app.overwolf.packages.on('ready', ...)` para inicializar `gep` e registra apenas os jogos suportados:
- **Marvel Rivals:** `gameId = 24890`
- **Overwatch:** `gameId = 10844` (com alias `28188` para Overwatch Korea)

Ao disparar `game-detected`, chama `setRequiredFeatures(gameId, features)` e encaminha `new-info-update` e `new-game-event` para o `GameAdapter` correspondente, que valida o payload com **Zod** e publica eventos normalizados no `GameEventBus`.

---

### 2.2 Marvel Rivals (`Game ID: 24890`)

**Features requisitadas no GEP:** `['gep_internal', 'game_info', 'match_info']`

#### Info Updates Mapeados

| Feature / Category | Chave GEP (`key`) | Payload Real (resumo) | Evento Normalizado (`GameEventBus`) | Observações de Engenharia & ToS |
| :--- | :--- | :--- | :--- | :--- |
| `game_info` | `scene` | `"Lobby"` \| `"Ingame"` | `GAME_SCENE_CHANGED` | Alterna estado entre lobby (bans/pre-match) e partida ativa. |
| `game_info` | `player_name`, `player_id` | `"Nick"`, `"1380486120"` | `LOCAL_PLAYER_IDENTIFIED` | Identifica o jogador local para destaque e histórico. |
| `match_info` | `match_id` | `"5664983_1735659917_..."` | `MATCH_METADATA_UPDATED` | Chave externa da partida para evitar duplicidade no SQLite. |
| `match_info` | `game_type` | `"Competitive"` \| `"Quick match"` \| `"Practice"` \| `"Arcade"` \| `"UNKNOWN"` | `MATCH_METADATA_UPDATED` | Controla exibição do painel de Bans (ativo em `Competitive`). |
| `match_info` | `game_mode`, `game_mode_id` | `"Convoy"` \| `"Convergence"` \| `"Domination"` \| `"UNKNOWN"` | `MATCH_METADATA_UPDATED` | Normalizado para enum interno `MatchMode`. |
| `match_info` | `map` | `"Hall of djaalia"`, etc. | `MAP_UPDATED` | Normalização case-insensitive + slug lookup para `maps.json`. |
| `match_info` | `roster_0` .. `roster_11` | JSON string com `uid`, `name`, `character_id`, `character_name`, `team`, `is_teammate`, `is_local`, `kills`, `deaths`, `assists`, `is_alive`, `is_disconnected`, `elo_score` | `ROSTER_SLOT_UPDATED` → agrega em `ROSTER_CHANGED` | **Quirk 1:** índices `0..11` mudam dinamicamente — rastrear sempre por `uid` (fallback: slot+team).<br>**Quirk 2:** Diamante 3+ oculta nomes como `*****` — marcar `isNameHidden: true`.<br>**ToS:** ignorar/descartar `ult_charge`. |
| `match_info` | `banned_characters` | JSON array `[{ character_id, character_name, is_teammate }]` | `BANS_UPDATED` | Exclui heróis banidos das recomendações e atualiza o painel de Bans. |
| `match_info` | `character_selection_screen` | `"true"` \| `"false"` | `HERO_SELECT_STATE_CHANGED` | Pode destacar automaticamente o widget de Counter Rápido no overlay. |
| `match_info` | `selected_character`, `hovered_character` | `{ character_id, character_name, role? }` | `LOCAL_HERO_FOCUS_UPDATED` | Pré-filtra função do jogador local quando ele seleciona/passa o mouse. |
| `match_info` | `match_outcome` | `"Victory"` \| `"Defeat"` \| `"Draw"` | `MATCH_OUTCOME_RECEIVED` | Normalizado em lowercase (`victory` \| `defeat` \| `draw`). |
| `match_info` | `player_stats` | `{ damage_dealt, damage_block, accuracy, total_heal }` | `LOCAL_STATS_UPDATED` | Somente estatísticas do **jogador local** para resumo pós-partida. |

#### Events Mapeados

| Evento GEP | Payload | Evento Normalizado (`GameEventBus`) | Ação no Outpick |
| :--- | :--- | :--- | :--- |
| `match_start` | `""` | `MATCH_STARTED` | Inicia sessão de partida em memória e marca `startedAt`. |
| `match_end` | `""` | `MATCH_ENDED` | Persiste `matches` e `match_snapshots` no SQLite e gera resumo pós-partida. |
| `round_start` / `round_end` | `""` | `ROUND_CHANGED` | Registra marco de round para snapshots de composição. |
| `kill` / `death` / `assist` | Total numérico (`number \| string`) | `LOCAL_KDA_EVENT` | Atualiza KDA local em tempo real. |
| `kill_feed` | JSON com `attacker`, `attacker_character_id`, `attacker_character_name`, `attacker_is_teammate`, `victim`, `victim_character_id`, `victim_character_name`, `victim_is_teammate` | `KILL_FEED_OBSERVED` | Confirma heróis visíveis no kill feed se houver latência no `roster_xx`. |

> **Campos explicitamente NÃO utilizados por política de conformidade:** `ability_cooldown_X`, `additional_ability_cd_X` (não usados para vantagem indevida) e `ult_charge` (nunca processado ou estimado para inimigos).

---

### 2.3 Overwatch (`Game ID: 10844`)

**Features requisitadas no GEP:** `['gep_internal', 'game_info', 'match_info', 'roster', 'kill', 'death', 'assist']`

#### Info Updates Mapeados

| Feature / Category | Chave GEP (`key`) | Payload Real (resumo) | Evento Normalizado (`GameEventBus`) | Observações de Engenharia & ToS |
| :--- | :--- | :--- | :--- | :--- |
| `game_info` | `game_state` | `"loading_screen_start"` \| `"game_loaded"` \| `"match_in_progress"` \| `"match_ended"` \| `"role_select_screen_start"` \| `"role_select_screen_end"` | `GAME_SCENE_CHANGED` | Detecta entrada em seleção de função/herói e transições de partida. |
| `game_info` | `battle_tag` | `"OverTheTop#2100"` | `LOCAL_PLAYER_IDENTIFIED` | Identifica o BattleTag local (convertendo `#` → `-` para consultas na OverFast API). |
| `game_info` | `game_mode` | Código numérico sem zeros à esquerda (ex.: `"21"` Escort, `"22"` Hybrid, `"23"` Control, `"109"` Flashpoint, `"224"` Clash, `"255"` Push) | `MATCH_METADATA_UPDATED` | Traduzido por lookup table oficial em `overwatch.constants.ts`. |
| `game_info` (`match_info`) | `game_type` | `"RANKED"` \| `"UNRANKED"` \| `"CUSTOM_GAME"` \| `"ARCADE"` \| `"PRACTICE"` \| etc. | `MATCH_METADATA_UPDATED` | Diferencia partidas competitivas de casuais no histórico SQLite. |
| `game_info` (`match_info`) | `game_queue_type` | `"ROLE_QUEUE"` \| `"OPEN_QUEUE"` | `MATCH_METADATA_UPDATED` | **Importante:** informa o motor se o jogador está travado na função (`ROLE_QUEUE`) ou livre para trocar de função (`OPEN_QUEUE`), além de diferenciar 5v5 vs 6v6 pelo tamanho efetivo do roster. |
| `match_info` | `map` | Código numérico string (ex.: `"212"` King's Row, `"388"` Watchpoint: Gibraltar, `"1645"` Ilios, `"2868"` Colosseo, `"3603"` New Junk City, `"4439"` Hanaoka) | `MAP_UPDATED` | Mapeado via tabela oficial de IDs para slug de `data/meta/overwatch/maps.json`. |
| `match_info` | `match_id`, `pseudo_match_id` | `"602871308"` / UUID Overwolf | `MATCH_METADATA_UPDATED` | Usa `match_id` com fallback para `pseudo_match_id`. |
| `match_info` | `match_outcome` | `"victory"` \| `"defeat"` | `MATCH_OUTCOME_RECEIVED` | Persiste resultado final no SQLite. |
| `roster` | `roster_0` .. `roster_11` | JSON string com `player_name`, `battlenet_tag`, `is_local`, `is_teammate`, `hero_name`, `hero_role`, `hero_id`, `team`, `kills`, `deaths`, `assists`, `damage`, `healed`, `mitigated` | `ROSTER_SLOT_UPDATED` → agrega em `ROSTER_CHANGED` | **Suporte 5v5 e 6v6:** o adaptador adapta-se dinamicamente a 10 ou 12 slots.<br>**Quirk:** em algumas versões do GEP, `hero_name` inimigo pode demorar no `roster_XX`; o adaptador enriquece com segurança usando `kill_feed` oficial já visível na tela. |
| `kill` / `death` / `assist` | `eliminations`, `deaths`, `assists` | Strings numéricas (`"6"`, `"5"`, `"5"`) | `LOCAL_KDA_EVENT` | Convertidos para inteiros via Zod (`z.coerce.number()`). |

#### Events Mapeados

| Evento GEP | Payload | Evento Normalizado (`GameEventBus`) | Ação no Outpick |
| :--- | :--- | :--- | :--- |
| `match_start` / `match_end` | `""` | `MATCH_STARTED` / `MATCH_ENDED` | Ciclo de vida da partida e gravação no SQLite. |
| `round_start` / `round_end` | `""` | `ROUND_CHANGED` | Registra snapshot de composição entre rodadas. |
| `elimination` / `death` / `assist` | Inteiro acumulado | `LOCAL_KDA_EVENT` | Atualiza KDA em memória. |
| `respawn` / `revive` | `null` | `LOCAL_RESPAWN_EVENT` | Opcionalmente exibe dica de swap rápida ao voltar para o spawn. |
| `kill_feed` | JSON com `attacker`, `victim`, `is_attacker_teammate`, `is_victim_teammate`, `attacker_hero_id`, `attacker_hero_name`, `victim_hero_id`, `victim_hero_name`, `supporter_*`, `revived_*` | `KILL_FEED_OBSERVED` | **Filtro obrigatório:** ignora IDs de construções/ultimates (`hero_id >= 4000`, ex.: `284666` Torbjörn Turret, `284671` D.Va Mech) para nunca registrar falso swap. |
| `game_exit` | `""` | `GAME_CLOSED` | Finaliza sessão ativa de forma limpa e recolhe o overlay. |

---

## 3. Schemas Zod de Dados de Meta, GEP e Motor

Todos os dados lidos de `data/meta/*.json`, payloads do GEP e respostas HTTP passam por validação estrita com **Zod** antes de entrar no estado da aplicação.

### 3.1 Tipos Base (`src/shared/schemas/common.schema.ts`)

```ts
import { z } from 'zod';

export const GameIdSchema = z.enum(['marvel-rivals', 'overwatch']);
export type GameId = z.infer<typeof GameIdSchema>;

export const MarvelRivalsRoleSchema = z.enum(['vanguard', 'duelist', 'strategist']);
export const OverwatchRoleSchema = z.enum(['tank', 'damage', 'support']);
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

export const TacticalTagSchema = z.enum([
  'flier',              // Herói aéreo / alta permanência no ar (ex: Iron Man, Storm, Pharah, Echo)
  'hitscan',            // Resposta direta contra ameaças aéreas (ex: Hela, Punisher, Soldier: 76, Ashe)
  'dive',               // Alta mobilidade de engajamento na backline (ex: Spider-Man, Black Panther, Winston, Tracer)
  'anti-dive',          // Controle de grupo / peel contra dive (ex: Namor, Peni Parker, Brigitte, Cassidy)
  'shield-tank',        // Barreira pesada que exige pressão de quebra (ex: Doctor Strange, Magneto, Reinhardt, Sigma)
  'shield-breaker',     // Alto DPS sustentado contra barreiras/tanques (ex: Punisher, Wolverine, Bastion, Reaper)
  'tank-buster',        // Pressão direta contra tanques de alto HP
  'immobile-support',   // Suporte vulnerável a dive sem peel (ex: Adam Warlock, Luna Snow, Ana, Zenyatta)
  'burst-heal',         // Cura explosiva para segurar foco pesado
  'cleanse',            // Remoção de efeitos negativos / anti-heal / CC (ex: Kiriko, Zarya, Cloak & Dagger)
  'sniper',             // Pressão de longa distância
  'high-ground-control',// Domínio vertical de terrenos elevados
  'cc-heavy',           // Forte controle de grupo
]);
export type TacticalTag = z.infer<typeof TacticalTagSchema>;
```

### 3.2 Schemas de Datasets de Meta (`src/shared/schemas/meta.schema.ts`)

```ts
import { z } from 'zod';
import {
  ArchetypeSchema,
  GameIdSchema,
  HeroRoleSchema,
  MetaTierSchema,
  TacticalTagSchema,
} from './common.schema';

/** Metadados comuns a um herói em ambos os jogos */
export const HeroMetaSchema = z.object({
  id: z.string().min(1),                 // slug canônico: "iron-man", "ana", "doctor-strange"
  name: z.string().min(1),               // nome de exibição: "Homem de Ferro" / "Iron Man"
  gepIds: z.array(z.string()).default([]),   // IDs numéricos do GEP (ex: ["1034"] no MR, ["315"] no OW)
  gepNames: z.array(z.string()).default([]), // Aliases em uppercase recebidos do GEP (ex: ["IRON MAN"])
  role: HeroRoleSchema,
  archetypes: z.array(ArchetypeSchema).min(1),
  tags: z.array(TacticalTagSchema).default([]),
  tier: MetaTierSchema,
  metaScore: z.number().min(0).max(100), // Normalizado para MetaTierScore (0..100)
  stats: z.object({
    winRate: z.number().min(0).max(100),
    pickRate: z.number().min(0).max(100),
    banRate: z.number().min(0).max(100).default(0),
  }),
  /** Opcional: afinidades diretas de sinergia com outros heróis (fora Team-Ups) */
  synergiesWith: z.array(
    z.object({
      heroId: z.string().min(1),
      bonus: z.number().min(1).max(30),
      reason: z.string().min(3).max(64),
    }),
  ).default([]),
});
export type HeroMeta = z.infer<typeof HeroMetaSchema>;

/** Características geométricas e estatísticas por mapa */
export const MapTraitSchema = z.enum([
  'high-ground-dominant',
  'long-sightlines',
  'tight-chokes',
  'open-skybox',
  'environmental-hazards',
  'flank-heavy',
]);

export const MapMetaSchema = z.object({
  id: z.string().min(1),                  // slug canônico: "kings-row", "hall-of-djalia"
  name: z.string().min(1),
  gepIds: z.array(z.string()).default([]),// ex: ["212"] no Overwatch
  gepNames: z.array(z.string()).default([]),
  mode: z.enum([
    // Marvel Rivals
    'convoy',
    'convergence',
    'domination',
    // Overwatch
    'escort',
    'hybrid',
    'control',
    'push',
    'flashpoint',
    'clash',
  ]),
  traits: z.array(MapTraitSchema).min(1),
  favoredArchetypes: z.array(ArchetypeSchema).default([]),
  /** Win rate esperado (0..100) por heroId neste mapa */
  heroWinRates: z.record(z.string(), z.number().min(0).max(100)).default({}),
});
export type MapMeta = z.infer<typeof MapMetaSchema>;

/** Entrada de matchup na matriz de counters */
export const CounterEntrySchema = z.object({
  heroId: z.string().min(1),       // Herói candidato
  targetHeroId: z.string().min(1), // Herói inimigo enfrentado
  /**
   * Vantagem do heroId sobre targetHeroId:
   * -100 (hard countered) a +100 (hard counter). 0 = neutro.
   */
  advantage: z.number().min(-100).max(100),
  reason: z.string().min(3).max(64), // Tag curta: "Hitscan pune voo constante"
});
export type CounterEntry = z.infer<typeof CounterEntrySchema>;

/** Mecânica exclusiva de Marvel Rivals: Team-Ups */
export const TeamUpSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),                    // ex: "Gamma Charge", "Voltaic Union"
  anchorHeroId: z.string().min(1),            // Herói âncora do Team-Up
  beneficiaryHeroIds: z.array(z.string().min(1)).min(1),
  synergyBonus: z.number().min(5).max(40),    // Bônus aplicado ao SynergyScore
  tier: MetaTierSchema,
  summary: z.string().min(3).max(80),         // ex: "+Ativa Gamma Charge com Hulk"
});
export type TeamUpMeta = z.infer<typeof TeamUpSchema>;

/** Envelopes versionados dos arquivos em data/meta/<game>/*.json */
export const HeroesDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  heroes: z.array(HeroMetaSchema).min(1),
});

export const MapsDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  maps: z.array(MapMetaSchema).min(1),
});

export const CountersDatasetSchema = z.object({
  game: GameIdSchema,
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  matchups: z.array(CounterEntrySchema),
});

export const TeamUpsDatasetSchema = z.object({
  game: z.literal('marvel-rivals'),
  patch: z.string().min(1),
  updatedAt: z.string().datetime(),
  teamUps: z.array(TeamUpSchema),
});
```

### 3.3 Schemas de Entrada GEP e Eventos Normalizados (`src/shared/schemas/gep.schema.ts`)

```ts
import { z } from 'zod';
import { GameIdSchema, HeroRoleSchema, MatchOutcomeSchema } from './common.schema';

/** Payload bruto de roster_xx no Marvel Rivals (ignora ult_charge por ToS) */
export const MarvelRivalsRawRosterSlotSchema = z.object({
  uid: z.coerce.string(),
  name: z.string().default('*****'),
  character_id: z.coerce.string().default(''),
  character_name: z.string().default(''),
  team: z.coerce.number(),
  is_teammate: z.boolean(),
  is_local: z.boolean().default(false),
  kills: z.coerce.number().int().nonnegative().default(0),
  deaths: z.coerce.number().int().nonnegative().default(0),
  assists: z.coerce.number().int().nonnegative().default(0),
  is_alive: z.boolean().default(true),
  is_disconnected: z.boolean().default(false),
  elo_score: z.coerce.number().optional(),
  // ult_charge omitido intencionalmente (strip padrão do Zod)
});

/** Payload bruto de roster_XX no Overwatch */
export const OverwatchRawRosterSlotSchema = z.object({
  player_name: z.string().default(''),
  battlenet_tag: z.string().default(''),
  is_local: z.boolean().default(false),
  is_teammate: z.boolean(),
  hero_name: z.string().default(''),
  hero_role: z.string().default(''),
  hero_id: z.coerce.number().int().nonnegative().default(0),
  team: z.coerce.number(),
  kills: z.coerce.number().int().nonnegative().default(0),
  deaths: z.coerce.number().int().nonnegative().default(0),
  assists: z.coerce.number().int().nonnegative().default(0),
});

/** Jogador normalizado (agnóstico de jogo) */
export const NormalizedPlayerSchema = z.object({
  playerKey: z.string().min(1),       // MR: uid | OW: battlenet_tag ou player_name
  displayName: z.string(),
  isNameHidden: z.boolean().default(false),
  teamSide: z.enum(['ally', 'enemy']),
  isLocal: z.boolean(),
  heroId: z.string().nullable(),      // slug canônico resolvido ou null se não escolheu
  heroRole: HeroRoleSchema.nullable(),
  kills: z.number().int().nonnegative(),
  deaths: z.number().int().nonnegative(),
  assists: z.number().int().nonnegative(),
  isDisconnected: z.boolean().default(false),
});
export type NormalizedPlayer = z.infer<typeof NormalizedPlayerSchema>;

/** Estado normalizado da partida ativa */
export const LiveMatchStateSchema = z.object({
  game: GameIdSchema.nullable(),
  isGameRunning: z.boolean(),
  scene: z.enum(['offline', 'lobby', 'hero_select', 'in_match', 'post_match']),
  matchId: z.string().nullable(),
  gameType: z.string().nullable(),    // Competitive, Ranked, Quick match, etc.
  queueType: z.enum(['role_queue', 'open_queue', 'unknown']).default('unknown'),
  teamSize: z.union([z.literal(5), z.literal(6)]).default(6),
  mapId: z.string().nullable(),
  mode: z.string().nullable(),
  allies: z.array(NormalizedPlayerSchema),
  enemies: z.array(NormalizedPlayerSchema),
  bannedHeroIds: z.array(z.string()),
  localHeroId: z.string().nullable(),
  localRoleFilter: HeroRoleSchema.nullable(),
  outcome: MatchOutcomeSchema,
  startedAt: z.number().nullable(),
  updatedAt: z.number(),
});
export type LiveMatchState = z.infer<typeof LiveMatchStateSchema>;
```

### 3.4 Schemas do Motor de Recomendação (`src/shared/schemas/engine.schema.ts`)

```ts
import { z } from 'zod';
import { ArchetypeSchema, HeroRoleSchema } from './common.schema';

export const ScoringWeightsSchema = z
  .object({
    counter: z.number().min(0).max(1).default(0.40),
    synergy: z.number().min(0).max(1).default(0.25),
    mapWinRate: z.number().min(0).max(1).default(0.15),
    metaTier: z.number().min(0).max(1).default(0.10),
    userPool: z.number().min(0).max(1).default(0.10),
  })
  .refine(
    (w) => Math.abs(w.counter + w.synergy + w.mapWinRate + w.metaTier + w.userPool - 1) < 0.001,
    { message: 'A soma dos pesos do Scoring Engine deve ser igual a 1.0 (100%).' },
  );
export type ScoringWeights = z.infer<typeof ScoringWeightsSchema>;

export const RecommendationReasonTagSchema = z.object({
  category: z.enum(['counter', 'synergy', 'team-up', 'map', 'meta', 'pool', 'archetype']),
  label: z.string().min(2).max(48), // ex: "+Countera Homem de Ferro", "+Ativa Team-Up", "+56% WR neste mapa"
  impact: z.number(),               // contribuição numérica para ordenação dos motivos
});

export const HeroRecommendationSchema = z.object({
  heroId: z.string(),
  heroName: z.string(),
  role: HeroRoleSchema,
  finalScore: z.number().min(0).max(100),
  breakdown: z.object({
    counterScore: z.number().min(0).max(100),
    synergyScore: z.number().min(0).max(100),
    mapWinRateScore: z.number().min(0).max(100),
    metaTierScore: z.number().min(0).max(100),
    userPoolBonus: z.number().min(0).max(100),
  }),
  inUserPool: z.boolean(),
  reasons: z.array(RecommendationReasonTagSchema).min(1).max(3),
  activatesTeamUps: z.array(z.string()).default([]),
});
export type HeroRecommendation = z.infer<typeof HeroRecommendationSchema>;

export const TacticalAlertSchema = z.object({
  id: z.string(),
  code: z.enum([
    'UNCONTESTED_AIR_THREAT',
    'LOW_ANTI_DIVE',
    'LOW_SHIELD_TANK_PRESSURE',
    'LOW_BURST_HEAL_OR_CLEANSE',
    'ARCHETYPE_MISMATCH',
    'MISSING_CORE_ROLE',
  ]),
  severity: z.enum(['critical', 'warning', 'info']),
  badge: z.string().max(40),    // Curto para o overlay: "Ameaça aérea sem resposta"
  detail: z.string().max(160),  // Detalhe para o Dashboard
  suggestedHeroIds: z.array(z.string()).max(3),
});
export type TacticalAlert = z.infer<typeof TacticalAlertSchema>;

export const EnemySwapEventSchema = z.object({
  id: z.string(),
  playerKey: z.string(),
  playerName: z.string(),
  fromHeroId: z.string(),
  toHeroId: z.string(),
  detectedAt: z.number(),
  topRecommendationChanged: z.boolean(),
  newTopHeroId: z.string().nullable(),
});
export type EnemySwapEvent = z.infer<typeof EnemySwapEventSchema>;

export const EngineEvaluationResultSchema = z.object({
  computedInMs: z.number().nonnegative(),
  allyArchetype: ArchetypeSchema,
  enemyArchetype: ArchetypeSchema,
  topRecommendations: z.array(HeroRecommendationSchema),
  alerts: z.array(TacticalAlertSchema),
  activeTeamUps: z.array(z.string()),
  banSuggestions: z.array(
    z.object({
      heroId: z.string(),
      score: z.number().min(0).max(100),
      reason: z.string(),
    }),
  ),
  latestSwap: EnemySwapEventSchema.nullable(),
});
```

---

## 4. Esquema do Banco de Dados Local (SQLite — `better-sqlite3`)

- **Local do arquivo:** `<app.getPath('userData')>/outpick.db` (e `:memory:` nos testes unitários).
- **Pragmas obrigatórios na inicialização:**
  ```sql
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  ```
- **Controle de migrações:** tabela `schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)` executada de forma transacional no boot do processo Main.

### 4.1 DDL Completo (`Migration v1`)

```sql
-- Controle de versão de migrações
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  applied_at  INTEGER NOT NULL
);

-- 1. Configurações globais do usuário (linha única id = 1)
CREATE TABLE IF NOT EXISTS user_settings (
  id                       INTEGER PRIMARY KEY CHECK (id = 1),
  default_game             TEXT NOT NULL DEFAULT 'marvel-rivals'
                           CHECK (default_game IN ('marvel-rivals', 'overwatch')),
  hotkey_toggle_overlay    TEXT NOT NULL DEFAULT 'Alt+X',
  hotkey_toggle_interactive TEXT NOT NULL DEFAULT 'Alt+I',
  overlay_enabled          INTEGER NOT NULL DEFAULT 1 CHECK (overlay_enabled IN (0, 1)),
  overlay_opacity          REAL NOT NULL DEFAULT 0.90 CHECK (overlay_opacity >= 0.30 AND overlay_opacity <= 1.00),
  overlay_widgets_json     TEXT NOT NULL DEFAULT '{}', -- Posições { x, y, visible, collapsed } de cada widget
  scoring_weights_json     TEXT NOT NULL DEFAULT '{"counter":0.40,"synergy":0.25,"mapWinRate":0.15,"metaTier":0.10,"userPool":0.10}',
  pool_boost_multiplier    REAL NOT NULL DEFAULT 1.00 CHECK (pool_boost_multiplier >= 0.00 AND pool_boost_multiplier <= 2.00),
  marvel_rivals_api_key    TEXT,                        -- Opcional; armazenada localmente (nunca enviada a terceiros além da API oficial)
  updated_at               INTEGER NOT NULL
);

-- 2. Hero Pool pessoal por jogo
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

-- 3. Histórico de partidas concluídas
CREATE TABLE IF NOT EXISTS matches (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  external_match_id TEXT,                              -- match_id do GEP (ou gerado no simulador)
  game              TEXT NOT NULL CHECK (game IN ('marvel-rivals', 'overwatch')),
  map_id            TEXT NOT NULL,
  mode              TEXT NOT NULL,
  game_type         TEXT NOT NULL DEFAULT 'unknown',   -- Competitive / Ranked / Quick match / Simulated
  is_simulated      INTEGER NOT NULL DEFAULT 0 CHECK (is_simulated IN (0, 1)),
  heroes_played_json TEXT NOT NULL,                    -- Array JSON de hero_ids usados pelo jogador local
  primary_hero_id   TEXT,                              -- Herói mais jogado na partida
  outcome           TEXT NOT NULL CHECK (outcome IN ('victory', 'defeat', 'draw', 'abandoned', 'unknown')),
  kills             INTEGER NOT NULL DEFAULT 0,
  deaths            INTEGER NOT NULL DEFAULT 0,
  assists           INTEGER NOT NULL DEFAULT 0,
  duration_seconds  INTEGER NOT NULL DEFAULT 0,
  started_at        INTEGER NOT NULL,
  ended_at          INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_game_external_id
  ON matches (game, external_match_id)
  WHERE external_match_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matches_game_ended_at
  ON matches (game, ended_at DESC);

CREATE INDEX IF NOT EXISTS idx_matches_game_map
  ON matches (game, map_id);

-- 4. Snapshots de composição e trocas durante a partida (base para WR pessoal contra cada herói inimigo)
CREATE TABLE IF NOT EXISTS match_snapshots (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id           INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  snapshot_type      TEXT NOT NULL CHECK (snapshot_type IN ('start', 'swap', 'round', 'end')),
  allies_heroes_json TEXT NOT NULL,   -- Array JSON de hero_ids aliados no instante
  enemies_heroes_json TEXT NOT NULL,  -- Array JSON de hero_ids inimigos no instante
  local_hero_id      TEXT,
  swap_event_json    TEXT,            -- JSON de EnemySwapEvent quando snapshot_type = 'swap'
  captured_at        INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_match_snapshots_match_id
  ON match_snapshots (match_id, captured_at ASC);

-- 5. Cache HTTP de APIs externas com TTL (OverFast API & MarvelRivalsAPI)
CREATE TABLE IF NOT EXISTS api_cache (
  cache_key    TEXT PRIMARY KEY,      -- ex: "overfast:player:TeKrop-2217", "mrapi:hero-stats:s2"
  provider     TEXT NOT NULL CHECK (provider IN ('overfast', 'marvel-rivals-api', 'meta-remote')),
  payload_json TEXT NOT NULL,
  http_status  INTEGER NOT NULL DEFAULT 200,
  fetched_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_cache_expires_at
  ON api_cache (expires_at);
```

### 4.2 Consultas Analíticas Chave Suportadas pelo Esquema

- **Win Rate pessoal por herói e por mapa:** agregação direta em `matches` filtrando `is_simulated = 0` (ou com toggle "Incluir partidas simuladas" na UI).
- **Piores matchups pessoais (WR contra cada herói inimigo):** `JOIN` entre `matches` e `match_snapshots` (`json_each(enemies_heroes_json)`) deduplicando por `(match_id, enemy_hero_id)` para calcular vitórias/derrotas reais enfrentando cada oponente.
- **Limpeza automática de cache:** `DELETE FROM api_cache WHERE expires_at < ?` executado na inicialização e sob demanda antes de miss de cache.

---

## 5. Contratos de IPC Seguro e Performance

### 5.1 Canais IPC Nomeados (`src/shared/ipc/channels.ts`)

- **Request / Response (`ipcRenderer.invoke`):**
  - `outpick:state:get-snapshot`
  - `outpick:settings:get` / `outpick:settings:update`
  - `outpick:pool:list` / `outpick:pool:upsert` / `outpick:pool:remove`
  - `outpick:matches:list` / `outpick:matches:get-stats` / `outpick:matches:delete`
  - `outpick:meta:get-game-data`
  - `outpick:engine:evaluate-manual` (para o Counter Picker Manual)
  - `outpick:scouting:get-player-profile` (consulta OverFast / MarvelRivalsAPI via cache SQLite)
  - `outpick:overlay:set-interactive` / `outpick:overlay:toggle` / `outpick:overlay:save-layout`
  - `outpick:mock:dispatch` (ativo apenas quando `OUTPICK_GEP_MODE=mock` ou em modo dev)
- **Server Push (`webContents.send` com throttling de 100ms):**
  - `outpick:push:state-updated` (delta/snapshot completo de partida + recomendações)
  - `outpick:push:overlay-mode-changed` (click-through vs interativo, visibilidade)
  - `outpick:push:enemy-swap-toast` (dispara toast de 5s no overlay sem re-renderizar widgets não relacionados)

### 5.2 Orçamento de Performance (Baixo Impacto em FPS)

| Requisito | Estratégia Técnica |
| :--- | :--- |
| **Recálculo do Scoring Engine < 10ms** | Estruturas pré-indexadas em `Map<HeroId, HeroMeta>` e `Map<string, CounterEntry>` em memória; zero I/O ou alocação pesada no hot path; benchmark validado em teste unitário. |
| **Zero roubo de foco/clique in-game** | Overlay criado com `focusable: false`, `transparent: true`, `alwaysOnTop: true`, `setIgnoreMouseEvents(true, { forward: true })` por padrão; `Alt+I` alterna para interativo; no `ow-electron` usa `overlay` package oficial (com opção `disableHardwareAcceleration` em janela leve de HUD estático ou `useSharedTexture` conforme perfil). |
| **CPU próxima de 0% no Renderer** | Throttling de IPC (100ms coalescendo updates de `roster_0..11`), `React.memo` em todos os widgets do overlay, seletores atômicos no Zustand (`useOutpickStore((s) => s.evaluation?.topRecommendations)`), zero animações pesadas com `backdrop-filter` excessivo no overlay. |

---

## 6. Integração com APIs Externas (Fase 5)

| Jogo | API | Base URL | Auth | TTL Cache SQLite | Tratamento de Perfil Privado / Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Overwatch** | OverFast API | `https://overfast-api.tekrop.fr` | Nenhuma (pública) | Perfis: 30 min · Heróis/Mapas: 24h | BattleTag `#` → `-`. Campo `privacy: "private"` ou 404/422 → `{ visibility: 'private' }`. HTTP 429/503 → serve cache stale se existir + backoff exponencial. |
| **Marvel Rivals** | MarvelRivalsAPI | `https://marvelrivalsapi.com/api/v1` (e `/v2`) | Header `x-api-key` (opcional nas Configurações) | Perfis: 30 min · Stats de Patch: 12h | Sem chave configurada → modo offline transparente usando `data/meta/marvel-rivals/`. Perfil oculto/403/404 ou nome `*****` → `{ visibility: 'private' }`. |

---

*Fim do documento da Fase 0. Aguardando aprovação para iniciar a **Fase 1 — Fundação do Projeto e Mock GEP**.*
