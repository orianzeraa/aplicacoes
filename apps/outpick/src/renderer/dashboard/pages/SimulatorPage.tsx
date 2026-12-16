import {
  Ban,
  Calculator,
  FlaskConical,
  Play,
  Power,
  RefreshCw,
  Square,
  Swords,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MOCK_SCENARIO_SUMMARIES } from '../../../shared/mock/scenarios';
import type { GameId, HeroRole } from '../../../shared/schemas/common.schema';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';
import { RecommendationCard } from '../../components/match/RecommendationCard';
import { SwapBanner } from '../../components/match/SwapBanner';
import { TacticalAlertsBar } from '../../components/match/TacticalAlertsBar';
import { HeroSearchSelect } from '../../components/ui/HeroSearchSelect';
import { HeroAvatar, RoleBadge } from '../../components/ui/RoleBadge';
import { useOutpickStore } from '../../store/use-outpick.store';
import { GAME_LABELS, ROLE_LABELS_PT } from '../../utils/formatters';

type SimulatorMode = 'gep-sim' | 'manual-picker';

const ROLES_BY_GAME: Record<GameId, HeroRole[]> = {
  'marvel-rivals': ['vanguard', 'duelist', 'strategist'],
  overwatch: ['tank', 'damage', 'support'],
};

export function SimulatorPage() {
  const [subMode, setSubMode] = useState<SimulatorMode>('gep-sim');

  const snapshot = useOutpickStore((s) => s.snapshot);
  const selectedGame = useOutpickStore((s) => s.selectedGame);
  const metaByGame = useOutpickStore((s) => s.metaByGame);
  const dispatchMock = useOutpickStore((s) => s.dispatchMock);
  const evaluateManual = useOutpickStore((s) => s.evaluateManual);
  const manualEvaluation = useOutpickStore((s) => s.manualEvaluation);

  // Estado do Counter Picker Manual
  const [manualGame, setManualGame] = useState<GameId>(selectedGame);
  const [manualMapId, setManualMapId] = useState<string>('');
  const [manualRole, setManualRole] = useState<HeroRole | null>(null);
  const [manualAllies, setManualAllies] = useState<string[]>([]);
  const [manualEnemies, setManualEnemies] = useState<string[]>([]);
  const [manualBans, setManualBans] = useState<string[]>([]);

  const live = snapshot?.liveMatch;
  const liveGame: GameId = live?.game ?? selectedGame;
  const liveMeta = metaByGame[liveGame];
  const manualMeta = metaByGame[manualGame];

  const liveHeroById = useMemo(
    () => new Map((liveMeta?.heroes ?? []).map((h) => [h.id, h])),
    [liveMeta?.heroes],
  );
  const manualHeroById = useMemo(
    () => new Map((manualMeta?.heroes ?? []).map((h) => [h.id, h])),
    [manualMeta?.heroes],
  );

  // Recalcula Counter Picker Manual sempre que a composição mudar
  useEffect(() => {
    if (subMode !== 'manual-picker') return;
    void evaluateManual({
      game: manualGame,
      mapId: manualMapId || null,
      allyHeroIds: manualAllies,
      enemyHeroIds: manualEnemies,
      bannedHeroIds: manualBans,
      roleFilter: manualRole,
      teamSize: manualGame === 'marvel-rivals' ? 6 : 5,
    });
  }, [
    subMode,
    manualGame,
    manualMapId,
    manualRole,
    manualAllies,
    manualEnemies,
    manualBans,
    evaluateManual,
  ]);

  const handleManualGameChange = (game: GameId) => {
    setManualGame(game);
    setManualMapId('');
    setManualRole(null);
    setManualAllies([]);
    setManualEnemies([]);
    setManualBans([]);
  };

  const addMockPlayer = (side: 'ally' | 'enemy', hero: HeroMeta) => {
    if (!live || !live.isGameRunning) return;
    const currentAllies = live.allies.map((p) => ({
      playerKey: p.playerKey,
      displayName: p.displayName,
      heroId: p.heroId ?? hero.id,
      isLocal: p.isLocal,
    }));
    const currentEnemies = live.enemies.map((p) => ({
      playerKey: p.playerKey,
      displayName: p.displayName,
      heroId: p.heroId ?? hero.id,
    }));

    if (side === 'ally') {
      if (currentAllies.length >= live.teamSize) return;
      const idx = currentAllies.length + 1;
      currentAllies.push({
        playerKey: `ally-${Date.now()}-${idx}`,
        displayName: idx === 1 ? 'Você' : `Aliado ${idx}`,
        heroId: hero.id,
        isLocal: currentAllies.length === 0,
      });
    } else {
      if (currentEnemies.length >= live.teamSize) return;
      const idx = currentEnemies.length + 1;
      currentEnemies.push({
        playerKey: `enemy-${Date.now()}-${idx}`,
        displayName: `Inimigo ${idx}`,
        heroId: hero.id,
      });
    }

    void dispatchMock({
      action: 'set_roster',
      allies: currentAllies,
      enemies: currentEnemies,
    });
  };

  return (
    <div className="space-y-5">
      {/* Alternador de modo: Simulador GEP vs Counter Picker Manual */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#131823] p-1">
          <button
            type="button"
            onClick={() => setSubMode('gep-sim')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subMode === 'gep-sim'
                ? 'bg-cyan-500 text-[#0B0E14]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            Simulador GEP Ao Vivo (Dev)
          </button>
          <button
            type="button"
            onClick={() => setSubMode('manual-picker')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subMode === 'manual-picker'
                ? 'bg-cyan-500 text-[#0B0E14]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calculator className="h-4 w-4" />
            Counter Picker Manual
          </button>
        </div>

        <span className="text-xs text-slate-400">
          {subMode === 'gep-sim'
            ? 'Injeta eventos reais no GameEventBus (mesmo pipeline do ow-electron)'
            : 'Consulta rápida fora da partida sem alterar o histórico'}
        </span>
      </div>

      {subMode === 'gep-sim' ? (
        <div className="space-y-5">
          {/* Controles de ciclo de vida do jogo e presets */}
          <section className="rounded-xl border border-slate-800 bg-[#131823] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void dispatchMock({ action: 'launch_game', game: 'marvel-rivals', teamSize: 6 })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-[#0B0E14] transition hover:bg-cyan-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  Abrir Marvel Rivals (6v6)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void dispatchMock({ action: 'launch_game', game: 'overwatch', teamSize: 5 })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-[#0B0E14] transition hover:bg-amber-300"
                >
                  <Play className="h-3.5 w-3.5" />
                  Abrir Overwatch (5v5)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void dispatchMock({ action: 'launch_game', game: 'overwatch', teamSize: 6 })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20"
                >
                  <Play className="h-3.5 w-3.5" />
                  Overwatch (6v6)
                </button>
                {live?.isGameRunning && (
                  <button
                    type="button"
                    onClick={() => void dispatchMock({ action: 'close_game' })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                  >
                    <Power className="h-3.5 w-3.5" />
                    Fechar Jogo
                  </button>
                )}
              </div>

              {live?.isGameRunning && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void dispatchMock({
                        action: 'record_kda',
                        killsDelta: 1,
                        deathsDelta: 0,
                        assistsDelta: 0,
                      })
                    }
                    className="rounded-md border border-slate-700 bg-[#0B0E14] px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:border-emerald-500/50"
                  >
                    +1 Abate ({live.localKda.kills})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void dispatchMock({
                        action: 'record_kda',
                        killsDelta: 0,
                        deathsDelta: 1,
                        assistsDelta: 0,
                      })
                    }
                    className="rounded-md border border-slate-700 bg-[#0B0E14] px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:border-rose-500/50"
                  >
                    +1 Morte ({live.localKda.deaths})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void dispatchMock({
                        action: 'record_kda',
                        killsDelta: 0,
                        deathsDelta: 0,
                        assistsDelta: 1,
                      })
                    }
                    className="rounded-md border border-slate-700 bg-[#0B0E14] px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:border-sky-500/50"
                  >
                    +1 Assist ({live.localKda.assists})
                  </button>
                </div>
              )}
            </div>

            {/* Presets de 1 clique */}
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Cenários Prontos (1 clique)
              </div>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                {MOCK_SCENARIO_SUMMARIES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void dispatchMock({ action: 'load_scenario', scenarioId: s.id })}
                    className="rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2 text-left transition hover:border-cyan-500/50"
                  >
                    <div className="text-[10px] font-semibold uppercase text-cyan-400">
                      {GAME_LABELS[s.game]} · {s.teamSize}v{s.teamSize}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-bold text-slate-100">{s.name}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Seleção de mapa e encerramento de partida */}
            {live?.isGameRunning && liveMeta && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-medium text-slate-400">Mapa:</label>
                  <select
                    value={live.mapId ?? ''}
                    onChange={(e) => {
                      const map = liveMeta.maps.find((m) => m.id === e.target.value);
                      if (map) {
                        void dispatchMock({
                          action: 'set_map',
                          mapId: map.id,
                          mode: map.mode,
                          gameType: 'Competitive',
                        });
                      }
                    }}
                    className="rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  >
                    <option value="">Selecionar mapa...</option>
                    {liveMeta.maps.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.mode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">Encerrar e salvar no SQLite:</span>
                  <button
                    type="button"
                    onClick={() => void dispatchMock({ action: 'end_match', outcome: 'victory' })}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Vitória
                  </button>
                  <button
                    type="button"
                    onClick={() => void dispatchMock({ action: 'end_match', outcome: 'defeat' })}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 border border-rose-500/40 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Derrota
                  </button>
                  <button
                    type="button"
                    onClick={() => void dispatchMock({ action: 'end_match', outcome: 'draw' })}
                    className="rounded-md bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    Empate
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Roster interativo com Swap ao vivo */}
          {live?.isGameRunning && liveMeta && (
            <>
              <SwapBanner swap={snapshot?.evaluation?.latestSwap ?? null} heroById={liveHeroById} />

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Aliados */}
                <section className="rounded-xl border border-cyan-500/25 bg-[#131823] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Aliados ({live.allies.length}/{live.teamSize})
                    </h3>
                  </div>

                  {live.allies.length < live.teamSize && (
                    <HeroSearchSelect
                      heroes={liveMeta.heroes}
                      disabledIds={new Set(live.allies.map((a) => a.heroId ?? ''))}
                      placeholder="Adicionar aliado (busca EN/PT)..."
                      onSelect={(hero) => addMockPlayer('ally', hero)}
                    />
                  )}

                  <div className="space-y-2">
                    {live.allies.map((player) => (
                      <div
                        key={player.playerKey}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="truncate text-xs font-semibold text-slate-200">
                            {player.displayName}
                            {player.isLocal ? ' (Você)' : ''}
                          </span>
                        </div>
                        <select
                          value={player.heroId ?? ''}
                          onChange={(e) =>
                            void dispatchMock({
                              action: 'swap_hero',
                              teamSide: 'ally',
                              playerKey: player.playerKey,
                              toHeroId: e.target.value,
                            })
                          }
                          className="rounded border border-slate-700 bg-[#131823] px-2 py-1 text-xs text-slate-100"
                        >
                          {liveMeta.heroes.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({ROLE_LABELS_PT[h.role]})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Inimigos (Disparar Swaps ao vivo!) */}
                <section className="rounded-xl border border-rose-500/25 bg-[#131823] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Inimigos — Disparar Swap Ao Vivo ({live.enemies.length}/{live.teamSize})
                    </h3>
                  </div>

                  {live.enemies.length < live.teamSize && (
                    <HeroSearchSelect
                      heroes={liveMeta.heroes}
                      disabledIds={new Set(live.enemies.map((e) => e.heroId ?? ''))}
                      placeholder="Adicionar inimigo (busca EN/PT)..."
                      onSelect={(hero) => addMockPlayer('enemy', hero)}
                    />
                  )}

                  <div className="space-y-2">
                    {live.enemies.map((player) => (
                      <div
                        key={player.playerKey}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2"
                      >
                        <span className="truncate text-xs font-semibold text-slate-200">
                          {player.displayName}
                        </span>
                        <select
                          value={player.heroId ?? ''}
                          onChange={(e) =>
                            void dispatchMock({
                              action: 'swap_hero',
                              teamSide: 'enemy',
                              playerKey: player.playerKey,
                              toHeroId: e.target.value,
                            })
                          }
                          className="rounded border border-rose-500/30 bg-[#131823] px-2 py-1 text-xs text-slate-100 focus:border-rose-400 focus:outline-none"
                        >
                          {liveMeta.heroes.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({ROLE_LABELS_PT[h.role]})
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Preview instantâneo do Motor durante a simulação */}
              {snapshot?.evaluation && (
                <section className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Resposta Instantânea do Motor ({snapshot.evaluation.computedInMs.toFixed(2)} ms)
                  </h3>
                  <div className="grid gap-3 xl:grid-cols-3">
                    {snapshot.evaluation.topRecommendations.slice(0, 3).map((rec, idx) => (
                      <RecommendationCard key={rec.heroId} rank={idx + 1} recommendation={rec} compact />
                    ))}
                  </div>
                  <TacticalAlertsBar alerts={snapshot.evaluation.alerts} heroById={liveHeroById} />
                </section>
              )}
            </>
          )}
        </div>
      ) : (
        /* COUNTER PICKER MANUAL */
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-800 bg-[#131823] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['marvel-rivals', 'overwatch'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleManualGameChange(g)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      manualGame === g
                        ? 'bg-cyan-500 text-[#0B0E14]'
                        : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {GAME_LABELS[g]}
                  </button>
                ))}

                <select
                  value={manualMapId}
                  onChange={(e) => setManualMapId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-100"
                >
                  <option value="">Todos os mapas (média geral)</option>
                  {(manualMeta?.maps ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.mode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setManualRole(null)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    manualRole === null
                      ? 'bg-cyan-500 text-[#0B0E14]'
                      : 'bg-[#0B0E14] text-slate-400'
                  }`}
                >
                  Todas Funções
                </button>
                {ROLES_BY_GAME[manualGame].map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setManualRole(role)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      manualRole === role
                        ? 'bg-cyan-500 text-[#0B0E14]'
                        : 'bg-[#0B0E14] text-slate-400'
                    }`}
                  >
                    {ROLE_LABELS_PT[role]}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setManualAllies([]);
                    setManualEnemies([]);
                    setManualBans([]);
                  }}
                  className="ml-2 inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                >
                  <Trash2 className="h-3 w-3" />
                  Limpar
                </button>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Coluna Inimigos */}
              <div className="space-y-2.5 rounded-lg border border-rose-500/25 bg-[#0B0E14]/70 p-3">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  Time Inimigo ({manualEnemies.length})
                </div>
                <HeroSearchSelect
                  heroes={manualMeta?.heroes ?? []}
                  disabledIds={new Set([...manualEnemies, ...manualBans])}
                  placeholder="Adicionar inimigo..."
                  onSelect={(h) => setManualEnemies((prev) => [...prev, h.id])}
                />
                <div className="flex flex-wrap gap-1.5">
                  {manualEnemies.map((id) => {
                    const h = manualHeroById.get(id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-1 text-xs font-medium text-rose-100"
                      >
                        {h?.name ?? id}
                        <button
                          type="button"
                          onClick={() => setManualEnemies((prev) => prev.filter((x) => x !== id))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Coluna Aliados */}
              <div className="space-y-2.5 rounded-lg border border-cyan-500/25 bg-[#0B0E14]/70 p-3">
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Seus Aliados ({manualAllies.length})
                </div>
                <HeroSearchSelect
                  heroes={manualMeta?.heroes ?? []}
                  disabledIds={new Set([...manualAllies, ...manualBans])}
                  placeholder="Adicionar aliado..."
                  onSelect={(h) => setManualAllies((prev) => [...prev, h.id])}
                />
                <div className="flex flex-wrap gap-1.5">
                  {manualAllies.map((id) => {
                    const h = manualHeroById.get(id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-1 text-xs font-medium text-cyan-100"
                      >
                        {h?.name ?? id}
                        <button
                          type="button"
                          onClick={() => setManualAllies((prev) => prev.filter((x) => x !== id))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Coluna Bans */}
              <div className="space-y-2.5 rounded-lg border border-slate-700 bg-[#0B0E14]/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Ban className="h-3.5 w-3.5 text-amber-400" />
                  Heróis Banidos ({manualBans.length})
                </div>
                <HeroSearchSelect
                  heroes={manualMeta?.heroes ?? []}
                  disabledIds={new Set(manualBans)}
                  placeholder="Banir herói..."
                  onSelect={(h) => setManualBans((prev) => [...prev, h.id])}
                />
                <div className="flex flex-wrap gap-1.5">
                  {manualBans.map((id) => {
                    const h = manualHeroById.get(id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-xs text-slate-300"
                      >
                        {h?.name ?? id}
                        <button
                          type="button"
                          onClick={() => setManualBans((prev) => prev.filter((x) => x !== id))}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {manualEvaluation && (
            <div className="space-y-4">
              <div className="grid gap-3 xl:grid-cols-3">
                {manualEvaluation.topRecommendations.slice(0, 3).map((rec, idx) => (
                  <RecommendationCard key={rec.heroId} rank={idx + 1} recommendation={rec} />
                ))}
              </div>

              <TacticalAlertsBar alerts={manualEvaluation.alerts} heroById={manualHeroById} />

              {/* Ranking completo */}
              <section className="rounded-xl border border-slate-800 bg-[#131823] p-4">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Swords className="h-4 w-4 text-cyan-400" />
                  Ranking Completo ({manualEvaluation.topRecommendations.length} heróis)
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {manualEvaluation.topRecommendations.slice(3, 12).map((rec, idx) => (
                    <div
                      key={rec.heroId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E14] px-3 py-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs text-slate-500">#{idx + 4}</span>
                        <HeroAvatar name={rec.heroName} role={rec.role} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-100">
                            {rec.heroName}
                          </div>
                          <RoleBadge role={rec.role} />
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-cyan-300">
                        {rec.finalScore.toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
