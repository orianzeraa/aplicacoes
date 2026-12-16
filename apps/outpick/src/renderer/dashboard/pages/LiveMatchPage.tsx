import {
  Activity,
  Ban,
  CheckCircle2,
  Cpu,
  FlaskConical,
  MapPin,
  Radio,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import { MOCK_SCENARIO_SUMMARIES } from '../../../shared/mock/scenarios';
import type { HeroRole } from '../../../shared/schemas/common.schema';
import type { NormalizedPlayer } from '../../../shared/schemas/gep.schema';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';
import { RecommendationCard } from '../../components/match/RecommendationCard';
import { SwapBanner } from '../../components/match/SwapBanner';
import { TacticalAlertsBar } from '../../components/match/TacticalAlertsBar';
import { PlayerProfileBadge } from '../../components/scouting/PlayerProfileBadge';
import { HeroAvatar, RoleBadge } from '../../components/ui/RoleBadge';
import { useOutpickStore } from '../../store/use-outpick.store';
import {
  ARCHETYPE_LABELS_PT,
  GAME_LABELS,
  MODE_LABELS_PT,
  ROLE_LABELS_PT,
} from '../../utils/formatters';

const ROLES_BY_GAME: Record<'marvel-rivals' | 'overwatch', HeroRole[]> = {
  'marvel-rivals': ['vanguard', 'duelist', 'strategist'],
  overwatch: ['tank', 'damage', 'support'],
};

function TeamRosterPanel({
  title,
  side,
  players,
  heroById,
  game,
  scoutingProfiles,
  onScout,
}: {
  title: string;
  side: 'ally' | 'enemy';
  players: NormalizedPlayer[];
  heroById: Map<string, HeroMeta>;
  game: 'marvel-rivals' | 'overwatch';
  scoutingProfiles: ReturnType<typeof useOutpickStore.getState>['scoutingProfiles'];
  onScout: (playerKey: string, displayName: string) => void;
}) {
  const accentBorder = side === 'ally' ? 'border-cyan-500/25' : 'border-rose-500/25';
  const titleColor = side === 'ally' ? 'text-cyan-300' : 'text-rose-300';

  return (
    <section className={`rounded-xl border bg-[#131823] p-4 ${accentBorder}`}>
      <div className="mb-3 flex items-center justify-between">
        <h3 className={`flex items-center gap-2 text-sm font-bold uppercase tracking-wider ${titleColor}`}>
          <Users className="h-4 w-4" />
          {title} ({players.length})
        </h3>
      </div>

      {players.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-800 px-3 py-6 text-center text-xs text-slate-500">
          Aguardando dados do roster via GEP...
        </div>
      ) : (
        <ul className="space-y-2">
          {players.map((player) => {
            const hero = player.heroId ? heroById.get(player.heroId) : null;
            const profileKey = `${game}:${player.playerKey}`;
            const profile = scoutingProfiles[profileKey];

            return (
              <li
                key={player.playerKey}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${
                  player.isLocal
                    ? 'border-cyan-400/40 bg-cyan-500/10'
                    : 'border-slate-800/90 bg-[#0B0E14]/80'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <HeroAvatar
                    name={hero?.name ?? '?'}
                    role={hero?.role ?? player.heroRole}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-100">
                        {player.displayName}
                      </span>
                      {player.isLocal && (
                        <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          VOCÊ
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                      <span>{hero?.name ?? 'Não selecionado'}</span>
                      {(hero?.role ?? player.heroRole) && (
                        <RoleBadge role={(hero?.role ?? player.heroRole)!} />
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-xs text-slate-400">
                    {player.kills}/{player.deaths}/{player.assists}
                  </span>
                  <PlayerProfileBadge
                    isNameHidden={player.isNameHidden}
                    profile={profile}
                    onRequestScout={() => onScout(player.playerKey, player.displayName)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function LiveMatchPage() {
  const snapshot = useOutpickStore((s) => s.snapshot);
  const metaByGame = useOutpickStore((s) => s.metaByGame);
  const scoutingProfiles = useOutpickStore((s) => s.scoutingProfiles);
  const dispatchMock = useOutpickStore((s) => s.dispatchMock);
  const fetchScoutingProfile = useOutpickStore((s) => s.fetchScoutingProfile);
  const setActiveTab = useOutpickStore((s) => s.setActiveTab);

  const live = snapshot?.liveMatch;
  const evaluation = snapshot?.evaluation ?? null;
  const activeGame = live?.game ?? null;
  const meta = activeGame ? metaByGame[activeGame] : undefined;

  const heroById = useMemo(
    () => new Map((meta?.heroes ?? []).map((h) => [h.id, h])),
    [meta?.heroes],
  );
  const activeMap = useMemo(
    () => (live?.mapId ? meta?.maps.find((m) => m.id === live.mapId) ?? null : null),
    [live?.mapId, meta?.maps],
  );

  // Estado offline / aguardando jogo
  if (!live || !live.isGameRunning || !activeGame) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-800 bg-[#131823] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-[#0B0E14] px-3 py-1 text-xs font-medium text-slate-300">
                <Radio className="h-3.5 w-3.5 text-slate-500" />
                Aguardando jogo via Overwolf GEP ({snapshot?.gepMode === 'gep' ? 'Produção' : 'Modo Simulador'})
              </div>
              <h2 className="mt-3 text-2xl font-bold text-slate-50">
                Nenhuma partida ativa no momento
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
                Abra <strong className="text-slate-200">Marvel Rivals</strong> ou{' '}
                <strong className="text-slate-200">Overwatch</strong> com o Overwolf GEP ativo, ou
                carregue um cenário simulado abaixo para testar o motor tático agora mesmo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('simulator')}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[#0B0E14] transition hover:bg-cyan-400"
            >
              <FlaskConical className="h-4 w-4" />
              Abrir Simulador GEP
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Iniciar cenário rápido (Simulador GEP)
          </h3>
          <div className="grid gap-3 md:grid-cols-2">
            {MOCK_SCENARIO_SUMMARIES.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                onClick={() => void dispatchMock({ action: 'load_scenario', scenarioId: scenario.id })}
                className="group rounded-xl border border-slate-800 bg-[#131823] p-4 text-left transition hover:border-cyan-500/50 hover:bg-[#171E2C]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                    {GAME_LABELS[scenario.game]} · {scenario.teamSize}v{scenario.teamSize}
                  </span>
                  <span className="text-xs font-medium text-slate-500 group-hover:text-cyan-400">
                    Carregar →
                  </span>
                </div>
                <div className="mt-2 text-sm font-bold text-slate-100">{scenario.name}</div>
                <p className="mt-1 text-xs text-slate-400">{scenario.description}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const roles = ROLES_BY_GAME[activeGame];
  const top3 = evaluation?.topRecommendations.slice(0, 3) ?? [];

  return (
    <div className="space-y-5">
      {/* Cabeçalho da Partida Ao Vivo */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#131823] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-300">
            <Activity className="h-3.5 w-3.5" />
            {GAME_LABELS[activeGame]} {live.isSimulated ? '(Simulado)' : 'Ao Vivo'}
          </span>

          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-100">
            <MapPin className="h-4 w-4 text-cyan-400" />
            {activeMap?.name ?? live.mapId ?? 'Mapa não identificado'}
          </span>

          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
            {MODE_LABELS_PT[live.mode ?? 'unknown'] ?? live.mode ?? 'Modo'} · {live.teamSize}v
            {live.teamSize}
          </span>

          {evaluation && (
            <span className="inline-flex items-center gap-1 rounded bg-[#0B0E14] px-2 py-0.5 font-mono text-[11px] text-slate-400">
              <Cpu className="h-3 w-3 text-cyan-400" />
              {evaluation.computedInMs.toFixed(2)} ms
            </span>
          )}
        </div>

        {/* Filtro rápido por função */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void dispatchMock({ action: 'set_role_filter', role: null })}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              live.localRoleFilter === null
                ? 'bg-cyan-500 text-[#0B0E14]'
                : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
            }`}
          >
            Todas
          </button>
          {roles.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => void dispatchMock({ action: 'set_role_filter', role })}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                live.localRoleFilter === role
                  ? 'bg-cyan-500 text-[#0B0E14]'
                  : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
              }`}
            >
              {ROLE_LABELS_PT[role]}
            </button>
          ))}
        </div>
      </section>

      {/* Resumo pós-partida quando finalizada */}
      {live.scene === 'post_match' && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <div>
              <div className="text-sm font-bold text-emerald-200">
                Partida encerrada ({live.outcome.toUpperCase()}) — salva no SQLite!
              </div>
              <div className="text-xs text-emerald-300/80">
                KDA local: {live.localKda.kills}/{live.localKda.deaths}/{live.localKda.assists} ·
                Confira seu histórico e matchups na aba Minha Hero Pool &amp; Histórico.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('pool')}
            className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
          >
            Ver Histórico
          </button>
        </section>
      )}

      {/* Banner de troca inimiga */}
      <SwapBanner swap={evaluation?.latestSwap ?? null} heroById={heroById} />

      {/* Top 3 Recomendações */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-200">
            <Swords className="h-4 w-4 text-cyan-400" />
            Top 3 Recomendações Táticas
          </h2>
          {evaluation && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                Aliados: {ARCHETYPE_LABELS_PT[evaluation.allyArchetype]}
              </span>
              <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-rose-300">
                Inimigos: {ARCHETYPE_LABELS_PT[evaluation.enemyArchetype]}
              </span>
            </div>
          )}
        </div>

        {top3.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#131823] p-6 text-center text-sm text-slate-400">
            Nenhum herói elegível encontrado para os filtros/bans atuais.
          </div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-3">
            {top3.map((rec, index) => (
              <RecommendationCard key={rec.heroId} rank={index + 1} recommendation={rec} />
            ))}
          </div>
        )}
      </section>

      {/* Alertas Táticos */}
      {evaluation && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Alertas Táticos de Composição
          </h3>
          <TacticalAlertsBar alerts={evaluation.alerts} heroById={heroById} />
        </section>
      )}

      {/* Team-Ups Ativos e Bans (Marvel Rivals) */}
      {activeGame === 'marvel-rivals' && evaluation && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-violet-500/25 bg-[#131823] p-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
              <Sparkles className="h-4 w-4" />
              Team-Ups Ativos no Seu Time
            </h3>
            {evaluation.activeTeamUps.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">
                Nenhum Team-Up ativo no momento. Confira as tags roxas nas recomendações acima para
                ativar sinergias extras.
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {evaluation.activeTeamUps.map((tu) => (
                  <span
                    key={tu}
                    className="rounded-md border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-xs font-semibold text-violet-200"
                  >
                    {tu}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-rose-500/25 bg-[#131823] p-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
              <Ban className="h-4 w-4" />
              Sugestões de Bans (Competitivo)
            </h3>
            <div className="mt-2.5 space-y-1.5">
              {evaluation.banSuggestions.map((ban) => (
                <div
                  key={ban.heroId}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#0B0E14] px-3 py-1.5 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-100">{ban.heroName}</span>
                    <span className="ml-2 text-slate-400">{ban.reason}</span>
                  </div>
                  <span className="font-mono font-bold text-rose-300">{ban.score}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Visão dos 2 Times */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TeamRosterPanel
          title="Seu Time"
          side="ally"
          players={live.allies}
          heroById={heroById}
          game={activeGame}
          scoutingProfiles={scoutingProfiles}
          onScout={(playerKey, displayName) =>
            void fetchScoutingProfile(activeGame, playerKey, displayName)
          }
        />
        <TeamRosterPanel
          title="Time Inimigo"
          side="enemy"
          players={live.enemies}
          heroById={heroById}
          game={activeGame}
          scoutingProfiles={scoutingProfiles}
          onScout={(playerKey, displayName) =>
            void fetchScoutingProfile(activeGame, playerKey, displayName)
          }
        />
      </div>
    </div>
  );
}
