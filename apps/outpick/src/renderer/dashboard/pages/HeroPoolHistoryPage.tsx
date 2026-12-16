import { History, Skull, Star, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Proficiency } from '../../../shared/schemas/common.schema';
import { HeroSearchSelect } from '../../components/ui/HeroSearchSelect';
import { HeroAvatar, RoleBadge } from '../../components/ui/RoleBadge';
import { useOutpickStore } from '../../store/use-outpick.store';
import { formatDuration, GAME_LABELS } from '../../utils/formatters';

const PROFICIENCY_META: Record<Proficiency, { label: string; badge: string }> = {
  main: { label: 'Main', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  comfortable: {
    label: 'Confortável',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  learning: {
    label: 'Aprendendo',
    badge: 'bg-slate-700/60 text-slate-300 border-slate-600',
  },
};

export function HeroPoolHistoryPage() {
  const selectedGame = useOutpickStore((s) => s.selectedGame);
  const setSelectedGame = useOutpickStore((s) => s.setSelectedGame);
  const metaByGame = useOutpickStore((s) => s.metaByGame);
  const heroPoolByGame = useOutpickStore((s) => s.heroPoolByGame);
  const matchesByGame = useOutpickStore((s) => s.matchesByGame);
  const statsByGame = useOutpickStore((s) => s.statsByGame);
  const includeSimulated = useOutpickStore((s) => s.includeSimulatedInStats);
  const setIncludeSimulated = useOutpickStore((s) => s.setIncludeSimulatedInStats);
  const upsertHeroPool = useOutpickStore((s) => s.upsertHeroPool);
  const removeHeroPool = useOutpickStore((s) => s.removeHeroPool);
  const deleteMatch = useOutpickStore((s) => s.deleteMatch);

  const [newProficiency, setNewProficiency] = useState<Proficiency>('main');

  const meta = metaByGame[selectedGame];
  const pool = useMemo(
    () => heroPoolByGame[selectedGame] ?? [],
    [heroPoolByGame, selectedGame],
  );
  const matches = matchesByGame[selectedGame] ?? [];
  const stats = statsByGame[selectedGame];

  const heroById = useMemo(
    () => new Map((meta?.heroes ?? []).map((h) => [h.id, h])),
    [meta?.heroes],
  );
  const mapById = useMemo(
    () => new Map((meta?.maps ?? []).map((m) => [m.id, m])),
    [meta?.maps],
  );

  const poolHeroIds = useMemo(() => new Set(pool.map((p) => p.heroId)), [pool]);

  return (
    <div className="space-y-6">
      {/* Seletor de jogo e filtro de simuladas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['marvel-rivals', 'overwatch'] as const).map((game) => (
            <button
              key={game}
              type="button"
              onClick={() => void setSelectedGame(game)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                selectedGame === game
                  ? 'bg-cyan-500 text-[#0B0E14]'
                  : 'bg-[#131823] text-slate-400 hover:text-slate-200'
              }`}
            >
              {GAME_LABELS[game]}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={includeSimulated}
            onChange={(e) => void setIncludeSimulated(e.target.checked)}
            className="h-4 w-4 rounded border-slate-700 bg-[#0B0E14] accent-cyan-500"
          />
          Incluir partidas simuladas nas estatísticas
        </label>
      </div>

      {/* Minha Hero Pool */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-amber-300">
              <Star className="h-4 w-4 fill-amber-300" />
              Minha Hero Pool ({pool.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Heróis marcados aqui recebem bônus no Scoring Engine e orientam as sugestões de ban.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400">Proficiência ao adicionar:</span>
            <select
              value={newProficiency}
              onChange={(e) => setNewProficiency(e.target.value as Proficiency)}
              className="rounded-lg border border-slate-700 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="main">Main (100% bônus)</option>
              <option value="comfortable">Confortável (72% bônus)</option>
              <option value="learning">Aprendendo (42% bônus)</option>
            </select>
          </div>
        </div>

        <HeroSearchSelect
          heroes={meta?.heroes ?? []}
          disabledIds={poolHeroIds}
          placeholder="Adicionar herói à sua Hero Pool (EN ou PT)..."
          onSelect={(hero) =>
            void upsertHeroPool({
              game: selectedGame,
              heroId: hero.id,
              proficiency: newProficiency,
              notes: '',
            })
          }
        />

        {pool.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
            Nenhum herói adicionado ainda para {GAME_LABELS[selectedGame]}. Busque acima para montar
            sua Hero Pool.
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {pool.map((entry) => {
              const hero = heroById.get(entry.heroId);
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B0E14] p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <HeroAvatar
                      name={hero?.name ?? entry.heroId}
                      role={hero?.role ?? null}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-100">
                        {hero?.name ?? entry.heroId}
                      </div>
                      {hero && <RoleBadge role={hero.role} />}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={entry.proficiency}
                      onChange={(e) =>
                        void upsertHeroPool({
                          game: selectedGame,
                          heroId: entry.heroId,
                          proficiency: e.target.value as Proficiency,
                          notes: entry.notes,
                        })
                      }
                      className={`rounded border px-2 py-1 text-[11px] font-semibold bg-[#131823] ${
                        PROFICIENCY_META[entry.proficiency].badge
                      }`}
                    >
                      <option value="main">Main</option>
                      <option value="comfortable">Confortável</option>
                      <option value="learning">Aprendendo</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void removeHeroPool(selectedGame, entry.heroId)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      title="Remover da Hero Pool"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Resumo de Estatísticas Pessoais (SQLite) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-800 bg-[#131823] p-4">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Trophy className="h-4 w-4" />
            Desempenho Geral
          </h3>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="font-mono text-3xl font-extrabold text-slate-50">
              {(stats?.winRate ?? 0).toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400">
              {stats?.wins ?? 0}V / {stats?.losses ?? 0}D ({stats?.totalMatches ?? 0} partidas)
            </span>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="text-[11px] font-semibold uppercase text-slate-500">Por Herói</div>
            {(stats?.byHero ?? []).slice(0, 4).map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between text-xs text-slate-300"
              >
                <span>{heroById.get(row.key)?.name ?? row.key}</span>
                <span className="font-mono">
                  {row.winRate.toFixed(0)}% ({row.wins}V-{row.losses}D)
                </span>
              </div>
            ))}
            {(stats?.byHero.length ?? 0) === 0 && (
              <div className="text-xs text-slate-500">Sem partidas registradas.</div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#131823] p-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Win Rate por Mapa
          </h3>
          <div className="mt-3 space-y-2">
            {(stats?.byMap ?? []).slice(0, 6).map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between rounded-lg bg-[#0B0E14] px-3 py-1.5 text-xs"
              >
                <span className="truncate text-slate-200">
                  {mapById.get(row.key)?.name ?? row.key}
                </span>
                <span className="font-mono font-semibold text-emerald-300">
                  {row.winRate.toFixed(0)}% ({row.matches}j)
                </span>
              </div>
            ))}
            {(stats?.byMap.length ?? 0) === 0 && (
              <div className="text-xs text-slate-500">Nenhum mapa contabilizado ainda.</div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-rose-500/25 bg-[#131823] p-4">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
            <Skull className="h-4 w-4" />
            Seus Piores Matchups (Inimigos)
          </h3>
          <div className="mt-3 space-y-2">
            {(stats?.worstEnemyMatchups ?? []).slice(0, 6).map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between rounded-lg bg-[#0B0E14] px-3 py-1.5 text-xs"
              >
                <span className="truncate text-slate-200">
                  vs {heroById.get(row.key)?.name ?? row.key}
                </span>
                <span className="font-mono font-semibold text-rose-300">
                  {row.winRate.toFixed(0)}% WR ({row.matches}j)
                </span>
              </div>
            ))}
            {(stats?.worstEnemyMatchups.length ?? 0) === 0 && (
              <div className="text-xs text-slate-500">
                Encerre partidas (reais ou simuladas) para ver contra quais heróis você mais perde.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Histórico de Partidas (SQLite) */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-4 space-y-3">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <History className="h-4 w-4 text-cyan-400" />
          Histórico de Partidas Salvas ({matches.length})
        </h3>

        {matches.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 px-4 py-8 text-center text-xs text-slate-500">
            Nenhuma partida salva no SQLite ainda. Experimente encerrar uma partida no Simulador GEP.
          </div>
        ) : (
          <div className="space-y-2">
            {matches.map((match) => {
              const outcomeBadge =
                match.outcome === 'victory'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : match.outcome === 'defeat'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-700/50 text-slate-300 border-slate-600';

              return (
                <div
                  key={match.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`rounded border px-2 py-0.5 font-bold uppercase ${outcomeBadge}`}>
                      {match.outcome === 'victory'
                        ? 'Vitória'
                        : match.outcome === 'defeat'
                          ? 'Derrota'
                          : match.outcome}
                    </span>
                    <span className="font-semibold text-slate-100">
                      {mapById.get(match.mapId)?.name ?? match.mapId}
                    </span>
                    <span className="text-slate-400">
                      {match.heroesPlayed
                        .map((id) => heroById.get(id)?.name ?? id)
                        .join(', ') || '—'}
                    </span>
                    {match.isSimulated && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        Simulada
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-300">
                      {match.kills}/{match.deaths}/{match.assists}
                    </span>
                    <span className="text-slate-500">{formatDuration(match.durationSeconds)}</span>
                    <button
                      type="button"
                      onClick={() => void deleteMatch(match.id)}
                      className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                      title="Excluir partida"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
