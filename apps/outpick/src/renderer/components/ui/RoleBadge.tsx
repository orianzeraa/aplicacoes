import { Crosshair, HeartPulse, Shield } from 'lucide-react';
import type { HeroRole } from '../../../shared/schemas/common.schema';
import {
  getHeroInitials,
  ROLE_COLORS,
  ROLE_LABELS_PT,
  TIER_COLORS,
} from '../../utils/formatters';

export function RoleIcon({ role, className = 'h-3.5 w-3.5' }: { role: HeroRole; className?: string }) {
  if (role === 'vanguard' || role === 'tank') {
    return <Shield className={className} />;
  }
  if (role === 'duelist' || role === 'damage') {
    return <Crosshair className={className} />;
  }
  return <HeartPulse className={className} />;
}

export function RoleBadge({ role }: { role: HeroRole }) {
  const style = ROLE_COLORS[role];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${style.badge}`}
    >
      <RoleIcon role={role} className="h-3 w-3" />
      {ROLE_LABELS_PT[role]}
    </span>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  const style = TIER_COLORS[tier] ?? TIER_COLORS.C;
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${style}`}
    >
      {tier}
    </span>
  );
}

export function HeroAvatar({
  name,
  role,
  size = 'md',
}: {
  name: string;
  role: HeroRole | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-7 w-7 text-[11px]'
      : size === 'lg'
        ? 'h-11 w-11 text-sm'
        : 'h-9 w-9 text-xs';
  const borderClass = role ? ROLE_COLORS[role].border : 'border-slate-700';

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-lg border bg-[#0B0E14] font-bold tracking-wider text-slate-100 ${sizeClass} ${borderClass}`}
    >
      {getHeroInitials(name)}
    </div>
  );
}
