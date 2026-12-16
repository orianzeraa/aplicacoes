import { Database, Lock, Search, ShieldCheck } from 'lucide-react';
import type { PlayerScoutingProfile } from '../../../shared/schemas/external-api.schema';

interface PlayerProfileBadgeProps {
  isNameHidden: boolean;
  profile?: PlayerScoutingProfile;
  onRequestScout?: () => void;
}

/**
 * Exibe dados de scouting público respeitando estritamente privacidade:
 * perfis privados ou ocultos ("*****") exibem estado neutro elegante sem quebrar o layout.
 */
export function PlayerProfileBadge({
  isNameHidden,
  profile,
  onRequestScout,
}: PlayerProfileBadgeProps) {
  if (isNameHidden) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-400">
        <Lock className="h-3 w-3" />
        Nome Oculto
      </span>
    );
  }

  if (!profile) {
    if (!onRequestScout) return null;
    return (
      <button
        type="button"
        onClick={onRequestScout}
        className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-[#0B0E14] px-2 py-0.5 text-[11px] text-slate-300 transition hover:border-cyan-500/50 hover:text-cyan-300"
      >
        <Search className="h-3 w-3" />
        Scout
      </button>
    );
  }

  if (profile.visibility === 'private') {
    return (
      <span
        title={profile.note}
        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-400"
      >
        <Lock className="h-3 w-3" />
        Perfil Privado
      </span>
    );
  }

  if (profile.visibility === 'unavailable') {
    return (
      <span
        title={profile.note}
        className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-500"
      >
        <Lock className="h-3 w-3" />
        Offline / Indisponível
      </span>
    );
  }

  const topHeroSummary =
    profile.topHeroes.length > 0
      ? `Principais: ${profile.topHeroes.map((h) => h.heroName).join(', ')}`
      : profile.note;

  return (
    <span
      title={topHeroSummary}
      className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
    >
      <ShieldCheck className="h-3 w-3" />
      {profile.rankLabel ?? 'Público'}
      {typeof profile.winRate === 'number' && ` · ${profile.winRate.toFixed(1)}% WR`}
      {profile.fromCache && (
        <Database className="h-2.5 w-2.5 opacity-70" aria-label="Servido via cache SQLite" />
      )}
    </span>
  );
}
