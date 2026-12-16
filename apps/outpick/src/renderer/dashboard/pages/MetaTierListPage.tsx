import { ArrowUpDown, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { GameId, HeroRole } from '../../../shared/schemas/common.schema';
import { HeroAvatar, RoleBadge, TierBadge } from '../../components/ui/RoleBadge';
import { useOutpickStore } from '../../store/use-outpick.store';
import {
  ARCHETYPE_LABELS_PT,
  GAME_LABELS,
  matchesHeroQuery,
  ROLE_LABELS_PT,
} from '../../utils/formatters';

type SortKey = 'metaScore' | 'winRate' | 'pickRate' | 'banRate' | 'name';

const ROLES_BY_GAME: Record<GameId, HeroRole[]> = {
  'marvel-rivals': ['vanguard', 'duelist', 'strategist'],
  overwatch: ['tank', 'damage', 'support'],
};

export function MetaTierListPage() {
  const selectedGame = useOutpickStore((s) => s.selectedGame);
  const setSelectedGame = useOutpickStore((s) => s.setSelectedGame);
  const metaByGame = useOutpickStore((s) => s.metaByGame);

  const [roleFilter, setRoleFilter] = useState<HeroRole | 'all'>('all');
  const [mapFilter, setMapFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('metaScore');
  const [sortDesc, setSortDesc] = useState(true);

  const meta = metaByGame[selectedGame];
  const selectedMap = useMemo(
    () => (mapFilter === 'all' ? null : meta?.maps.find((m) => m.id === mapFilter) ?? null),
    [mapFilter, meta?.maps],
  );

  const rows = useMemo(() => {
    const heroes = meta?.heroes ?? [];
    return heroes
      .filter((h) => roleFilter === 'all' || h.role === roleFilter)
      .filter((h) => matchesHeroQuery(h, query))
      .map((hero) => {
        const mapWinRate = selectedMap?.heroWinRates[hero.id];
        return {
          hero,
          effectiveWinRate: typeof mapWinRate === 'number' ? mapWinRate : hero.stats.winRate,
          isMapSpecific: typeof mapWinRate === 'number',
        };
      })
      .sort((a, b) => {
        const dir = sortDesc ? -1 : 1;
        switch (sortBy) {
          case 'name':
            return a.hero.name.localeCompare(b.hero.name) * (sortDesc ? -1 : 1);
          case 'winRate':
            return (a.effectiveWinRate - b.effectiveWinRate) * dir;
          case 'pickRate':
            return (a.hero.stats.pickRate - b.hero.stats.pickRate) * dir;
          case 'banRate':
            return (a.hero.stats.banRate - b.hero.stats.banRate) * dir;
          default:
            return (a.hero.metaScore - b.hero.metaScore) * dir;
        }
      });
  }, [meta?.heroes, roleFilter, query, selectedMap, sortBy, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortDesc(key !== 'name');
    }
  };

  return (
    <div className="space-y-5">
      {/* Barra de filtros */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['marvel-rivals', 'overwatch'] as const).map((game) => (
              <button
                key={game}
                type="button"
                onClick={() => {
                  void setSelectedGame(game);
                  setRoleFilter('all');
                  setMapFilter('all');
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  selectedGame === game
                    ? 'bg-cyan-500 text-[#0B0E14]'
                    : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
                }`}
              >
                {GAME_LABELS[game]}
              </button>
            ))}

            {meta && (
              <span className="rounded-md border border-slate-700 bg-[#0B0E14] px-2.5 py-1 font-mono text-xs text-cyan-300">
                Patch {meta.patch}
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar herói (EN ou PT)..."
              className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                roleFilter === 'all'
                  ? 'bg-cyan-500 text-[#0B0E14]'
                  : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
              }`}
            >
              Todas Funções
            </button>
            {ROLES_BY_GAME[selectedGame].map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  roleFilter === role
                    ? 'bg-cyan-500 text-[#0B0E14]'
                    : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200'
                }`}
              >
                {ROLE_LABELS_PT[role]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400">Mapa:</label>
            <select
              value={mapFilter}
              onChange={(e) => setMapFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-100"
            >
              <option value="all">Todos os mapas (Global)</option>
              {(meta?.maps ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.mode})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Tabela de Meta & Tier List */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#131823]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0B0E14]/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    Herói <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">Função</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('metaScore')}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    Tier <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">Arquétipo</th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('winRate')}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    {selectedMap ? 'WR Mapa' : 'Win Rate'} <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('pickRate')}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    Pick Rate <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('banRate')}
                    className="inline-flex items-center gap-1 hover:text-slate-200"
                  >
                    Ban Rate <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {rows.map(({ hero, effectiveWinRate, isMapSpecific }) => (
                <tr key={hero.id} className="transition hover:bg-slate-800/35">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <HeroAvatar name={hero.name} role={hero.role} size="sm" />
                      <div>
                        <div className="font-semibold text-slate-100">{hero.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {hero.tags.slice(0, 3).join(' · ')}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <RoleBadge role={hero.role} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <TierBadge tier={hero.tier} />
                      <span className="font-mono text-xs text-slate-400">{hero.metaScore}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">
                    {hero.archetypes.map((a) => ARCHETYPE_LABELS_PT[a] ?? a).join(' / ')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                    <span
                      className={
                        effectiveWinRate >= 53
                          ? 'text-emerald-300'
                          : effectiveWinRate < 50
                            ? 'text-rose-300'
                            : 'text-slate-200'
                      }
                    >
                      {effectiveWinRate.toFixed(1)}%
                    </span>
                    {isMapSpecific && (
                      <span className="ml-1 text-[10px] text-cyan-400" title="Dado específico do mapa">
                        ★
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                    {hero.stats.pickRate.toFixed(1)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-300">
                    {hero.stats.banRate.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tabela de Team-Ups no Marvel Rivals */}
      {selectedGame === 'marvel-rivals' && meta && meta.teamUps.length > 0 && (
        <section className="rounded-xl border border-violet-500/25 bg-[#131823] p-4 space-y-3">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
            <Sparkles className="h-4 w-4" />
            Team-Ups Mapeados no Patch {meta.patch}
          </h3>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {meta.teamUps.map((tu) => (
              <div
                key={tu.id}
                className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-violet-200">{tu.name}</span>
                  <TierBadge tier={tu.tier} />
                </div>
                <div className="mt-1.5 text-slate-400">
                  Âncora:{' '}
                  <strong className="text-slate-100">
                    {meta.heroes.find((h) => h.id === tu.anchorHeroId)?.name ?? tu.anchorHeroId}
                  </strong>
                </div>
                <div className="mt-0.5 text-slate-400">
                  Beneficiados:{' '}
                  <span className="text-slate-200">
                    {tu.beneficiaryHeroIds
                      .map((id) => meta.heroes.find((h) => h.id === id)?.name ?? id)
                      .join(', ')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
