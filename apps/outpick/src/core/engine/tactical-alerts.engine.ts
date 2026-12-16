import type { Archetype, HeroRole, TacticalTag } from '../../shared/schemas/common.schema';
import type { TacticalAlert } from '../../shared/schemas/engine.schema';
import type { HeroMeta, MapMeta } from '../../shared/schemas/meta.schema';
import type { IndexedGameMeta } from './meta-index';

export interface TacticalAlertsInput {
  meta: IndexedGameMeta;
  allyHeroIds: readonly string[];
  enemyHeroIds: readonly string[];
  bannedHeroIds: readonly string[];
  map: MapMeta | null;
  allyArchetype: Archetype;
  roleFilter: HeroRole | null;
}

function getHeroes(heroIds: readonly string[], meta: IndexedGameMeta): HeroMeta[] {
  const result: HeroMeta[] = [];
  for (const id of heroIds) {
    const hero = meta.heroById.get(id);
    if (hero) result.push(hero);
  }
  return result;
}

function countWithTag(heroes: readonly HeroMeta[], tag: TacticalTag): number {
  return heroes.filter((h) => h.tags.includes(tag)).length;
}

function pickSuggestedHeroes(
  meta: IndexedGameMeta,
  requiredTags: readonly TacticalTag[],
  excludedIds: ReadonlySet<string>,
  roleFilter: HeroRole | null,
): string[] {
  const candidates = meta.bundle.heroes
    .filter((hero) => !excludedIds.has(hero.id))
    .filter((hero) => requiredTags.some((tag) => hero.tags.includes(tag)))
    .sort((a, b) => {
      const aRoleMatch = roleFilter && a.role === roleFilter ? 1 : 0;
      const bRoleMatch = roleFilter && b.role === roleFilter ? 1 : 0;
      if (aRoleMatch !== bRoleMatch) return bRoleMatch - aRoleMatch;
      return b.metaScore - a.metaScore;
    });

  return candidates.slice(0, 3).map((h) => h.id);
}

/**
 * Rule Engine tático que detecta lacunas críticas na composição aliada em tempo real
 * e emite badges curtos prontos para o Overlay e detalhes para o Dashboard.
 */
export function evaluateTacticalAlerts(input: TacticalAlertsInput): TacticalAlert[] {
  const allies = getHeroes(input.allyHeroIds, input.meta);
  const enemies = getHeroes(input.enemyHeroIds, input.meta);

  if (allies.length === 0 && enemies.length === 0) {
    return [];
  }

  const excluded = new Set<string>([...input.allyHeroIds, ...input.bannedHeroIds]);
  const alerts: TacticalAlert[] = [];

  // 1. Ameaça aérea sem resposta (inimigos voadores sem hitscan aliado)
  const enemyFliers = enemies.filter((h) => h.tags.includes('flier'));
  const allyHitscans = allies.filter((h) => h.tags.includes('hitscan'));

  if (enemyFliers.length >= 1 && allyHitscans.length === 0) {
    const flierNames = enemyFliers.map((h) => h.name).join(', ');
    alerts.push({
      id: 'alert-air-threat',
      code: 'UNCONTESTED_AIR_THREAT',
      severity: 'critical',
      badge: 'Ameaca aerea sem resposta',
      detail: `${flierNames} jogando livre no ar sem nenhum hitscan no seu time.`,
      suggestedHeroIds: pickSuggestedHeroes(input.meta, ['hitscan'], excluded, input.roleFilter),
    });
  }

  // 2. Falta de controle / anti-dive contra composição pesada em dive
  const enemyDivers = countWithTag(enemies, 'dive');
  const allyAntiDive = countWithTag(allies, 'anti-dive');
  const allyImmobileSupports = countWithTag(allies, 'immobile-support');

  if (
    (enemyDivers >= 2 && allyAntiDive === 0) ||
    (enemyDivers >= 2 && allyImmobileSupports >= 1 && allyAntiDive < 1)
  ) {
    alerts.push({
      id: 'alert-low-anti-dive',
      code: 'LOW_ANTI_DIVE',
      severity: 'critical',
      badge: 'Falta de anti-dive / peel',
      detail:
        allyImmobileSupports > 0
          ? 'Dive inimigo pesado contra suportes imoveis sem controle de grupo ou peel.'
          : 'Composicao inimiga focada em dive sem herois de anti-dive no seu time.',
      suggestedHeroIds: pickSuggestedHeroes(
        input.meta,
        ['anti-dive', 'cc-heavy'],
        excluded,
        input.roleFilter,
      ),
    });
  }

  // 3. Falta de pressão em escudos / tanques
  const enemyShieldTanks = countWithTag(enemies, 'shield-tank');
  const allyShieldOrTankPressure = allies.filter(
    (h) => h.tags.includes('shield-breaker') || h.tags.includes('tank-buster'),
  ).length;

  if (
    (enemyShieldTanks >= 2 && allyShieldOrTankPressure === 0) ||
    (enemyShieldTanks >= 1 && enemies.length >= 4 && allyShieldOrTankPressure === 0)
  ) {
    alerts.push({
      id: 'alert-shield-pressure',
      code: 'LOW_SHIELD_TANK_PRESSURE',
      severity: enemyShieldTanks >= 2 ? 'critical' : 'warning',
      badge: 'Baixa pressao em escudos',
      detail: 'Falta dano sustentado para quebrar barreiras e pressionar a linha frontal inimiga.',
      suggestedHeroIds: pickSuggestedHeroes(
        input.meta,
        ['shield-breaker', 'tank-buster'],
        excluded,
        input.roleFilter,
      ),
    });
  }

  // 4. Falta de burst heal ou cleanse
  const allyBurstHeal = countWithTag(allies, 'burst-heal');
  const allyCleanse = countWithTag(allies, 'cleanse');
  const enemyCcHeavy = countWithTag(enemies, 'cc-heavy');
  const enemyHasAna = enemies.some((h) => h.id === 'ana');

  if (allies.length >= 3 && allyBurstHeal === 0) {
    alerts.push({
      id: 'alert-burst-heal',
      code: 'LOW_BURST_HEAL_OR_CLEANSE',
      severity: 'warning',
      badge: 'Falta burst heal no time',
      detail: 'Seu time carece de cura explosiva para segurar engajamentos de alto dano.',
      suggestedHeroIds: pickSuggestedHeroes(input.meta, ['burst-heal'], excluded, input.roleFilter),
    });
  } else if ((enemyHasAna || enemyCcHeavy >= 2) && allyCleanse === 0 && allies.length >= 3) {
    alerts.push({
      id: 'alert-cleanse',
      code: 'LOW_BURST_HEAL_OR_CLEANSE',
      severity: 'warning',
      badge: 'Falta cleanse contra CC/Anti',
      detail: 'Inimigos possuem forte controle de grupo ou anti-cura sem resposta de cleanse.',
      suggestedHeroIds: pickSuggestedHeroes(input.meta, ['cleanse'], excluded, input.roleFilter),
    });
  }

  // 5. Falta de função essencial (quando roster aliado já tem >= 4 heróis)
  if (allies.length >= 4) {
    const isMarvel = input.meta.bundle.game === 'marvel-rivals';
    const supportRole: HeroRole = isMarvel ? 'strategist' : 'support';
    const tankRole: HeroRole = isMarvel ? 'vanguard' : 'tank';

    const supportCount = allies.filter((h) => h.role === supportRole).length;
    const tankCount = allies.filter((h) => h.role === tankRole).length;

    if (supportCount === 0) {
      alerts.push({
        id: 'alert-missing-support',
        code: 'MISSING_CORE_ROLE',
        severity: 'critical',
        badge: isMarvel ? 'Sem Strategist no time' : 'Sem Support no time',
        detail: 'Composicao sem cura dedicada compromete todas as lutas prolongadas.',
        suggestedHeroIds: input.meta.bundle.heroes
          .filter((h) => h.role === supportRole && !excluded.has(h.id))
          .sort((a, b) => b.metaScore - a.metaScore)
          .slice(0, 3)
          .map((h) => h.id),
      });
    } else if (tankCount === 0) {
      alerts.push({
        id: 'alert-missing-tank',
        code: 'MISSING_CORE_ROLE',
        severity: 'warning',
        badge: isMarvel ? 'Sem Vanguard no time' : 'Sem Tank no time',
        detail: 'Falta linha de frente para disputar objetivo e criar espaco.',
        suggestedHeroIds: input.meta.bundle.heroes
          .filter((h) => h.role === tankRole && !excluded.has(h.id))
          .sort((a, b) => b.metaScore - a.metaScore)
          .slice(0, 3)
          .map((h) => h.id),
      });
    }
  }

  // 6. Alerta informativo de arquétipo vs geometria de mapa (especialmente útil no Overwatch)
  if (
    input.map &&
    allies.length >= 4 &&
    input.allyArchetype !== 'hybrid' &&
    input.map.favoredArchetypes.length > 0 &&
    !input.map.favoredArchetypes.includes(input.allyArchetype)
  ) {
    const favoredLabel = input.map.favoredArchetypes.join('/').toUpperCase();
    alerts.push({
      id: 'alert-archetype-mismatch',
      code: 'ARCHETYPE_MISMATCH',
      severity: 'info',
      badge: `Mapa favorece ${favoredLabel}`,
      detail: `${input.map.name} favorece composicoes ${favoredLabel}; sua comp atual e ${input.allyArchetype.toUpperCase()}.`,
      suggestedHeroIds: input.meta.bundle.heroes
        .filter(
          (h) =>
            !excluded.has(h.id) &&
            (!input.roleFilter || h.role === input.roleFilter) &&
            input.map!.favoredArchetypes.includes(h.archetypes[0] ?? 'hybrid'),
        )
        .sort((a, b) => b.metaScore - a.metaScore)
        .slice(0, 3)
        .map((h) => h.id),
    });
  }

  return alerts;
}
