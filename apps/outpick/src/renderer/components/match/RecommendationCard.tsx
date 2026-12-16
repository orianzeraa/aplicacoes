import { Sparkles, Star } from 'lucide-react';
import { memo } from 'react';
import type { HeroRecommendation } from '../../../shared/schemas/engine.schema';
import { HeroAvatar, RoleBadge } from '../ui/RoleBadge';

interface RecommendationCardProps {
  rank: number;
  recommendation: HeroRecommendation;
  compact?: boolean;
}

const RANK_ACCENTS: Record<number, string> = {
  1: 'border-cyan-400/50 bg-gradient-to-br from-cyan-500/10 via-[#131823] to-[#131823]',
  2: 'border-slate-700/80 bg-[#131823]',
  3: 'border-slate-800 bg-[#131823]',
};

const REASON_STYLES: Record<string, string> = {
  counter: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'team-up': 'bg-violet-500/20 text-violet-200 border-violet-500/40',
  synergy: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  map: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  pool: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  archetype: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  meta: 'bg-slate-700/40 text-slate-300 border-slate-700',
};

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono font-semibold text-slate-200">{Math.round(value)}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-cyan-400 transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
    </div>
  );
}

export const RecommendationCard = memo(function RecommendationCard({
  rank,
  recommendation,
  compact = false,
}: RecommendationCardProps) {
  const accent = RANK_ACCENTS[rank] ?? RANK_ACCENTS[3];

  return (
    <article className={`rounded-xl border p-4 transition ${accent}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
              rank === 1
                ? 'bg-cyan-400 text-[#0B0E14]'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            #{rank}
          </div>
          <HeroAvatar name={recommendation.heroName} role={recommendation.role} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-base font-bold text-slate-50">
                {recommendation.heroName}
              </h3>
              {recommendation.inUserPool && (
                <span
                  title="Na sua Hero Pool"
                  className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                >
                  <Star className="h-3 w-3 fill-amber-300" />
                  Pool
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <RoleBadge role={recommendation.role} />
              {recommendation.activatesTeamUps.map((tu) => (
                <span
                  key={tu}
                  className="inline-flex items-center gap-1 rounded border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {tu}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="font-mono text-2xl font-extrabold leading-none text-cyan-300">
            {recommendation.finalScore.toFixed(1)}
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wider text-slate-500">
            Score
          </div>
        </div>
      </div>

      {/* Tags curtas de justificativa (Por quê?) */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {recommendation.reasons.map((reason, idx) => (
          <span
            key={`${reason.category}-${idx}`}
            className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
              REASON_STYLES[reason.category] ?? REASON_STYLES.meta
            }`}
          >
            {reason.label}
          </span>
        ))}
      </div>

      {!compact && (
        <div className="mt-4 grid grid-cols-5 gap-2 border-t border-slate-800/80 pt-3">
          <ScoreBar label="Counter" value={recommendation.breakdown.counterScore} />
          <ScoreBar label="Sinergia" value={recommendation.breakdown.synergyScore} />
          <ScoreBar label="Mapa" value={recommendation.breakdown.mapWinRateScore} />
          <ScoreBar label="Meta" value={recommendation.breakdown.metaTierScore} />
          <ScoreBar label="Pool" value={recommendation.breakdown.userPoolBonus} />
        </div>
      )}
    </article>
  );
});
