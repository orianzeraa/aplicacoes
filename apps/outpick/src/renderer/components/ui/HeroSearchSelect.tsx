import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { HeroMeta } from '../../../shared/schemas/meta.schema';
import { matchesHeroQuery } from '../../utils/formatters';
import { HeroAvatar, RoleBadge } from './RoleBadge';

interface HeroSearchSelectProps {
  heroes: HeroMeta[];
  placeholder?: string;
  disabledIds?: ReadonlySet<string>;
  onSelect: (hero: HeroMeta) => void;
}

export function HeroSearchSelect({
  heroes,
  placeholder = 'Buscar herói (EN ou PT, ex: Homem de Ferro, Winton)...',
  disabledIds,
  onSelect,
}: HeroSearchSelectProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    return heroes
      .filter((h) => !disabledIds?.has(h.id))
      .filter((h) => matchesHeroQuery(h, query))
      .slice(0, 8);
  }, [heroes, disabledIds, query]);

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-800 bg-[#0B0E14] py-2 pl-9 pr-8 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 text-slate-500 hover:text-slate-300"
            aria-label="Limpar busca"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-700/80 bg-[#131823] p-1 shadow-2xl">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">Nenhum herói encontrado.</div>
          ) : (
            filtered.map((hero) => (
              <button
                key={hero.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(hero);
                  setQuery('');
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition hover:bg-slate-800/80"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <HeroAvatar name={hero.name} role={hero.role} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-100">{hero.name}</div>
                    {hero.aliases.length > 0 && (
                      <div className="truncate text-[11px] text-slate-500">
                        {hero.aliases.slice(0, 2).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
                <RoleBadge role={hero.role} />
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
