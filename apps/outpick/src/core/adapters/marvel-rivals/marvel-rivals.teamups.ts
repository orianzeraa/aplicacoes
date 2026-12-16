import type { TeamUpMeta } from '../../../shared/schemas/meta.schema';
import type { IndexedGameMeta } from '../../engine/meta-index';

export interface CandidateTeamUpBonus {
  bonus: number;
  teamUpNames: string[];
  topReason: string | null;
}

/**
 * Identifica todos os Team-Ups atualmente ativos na composição aliada
 * (âncora + pelo menos um beneficiado presentes).
 */
export function getActiveTeamUps(allyHeroIds: readonly string[], meta: IndexedGameMeta): TeamUpMeta[] {
  if (meta.bundle.game !== 'marvel-rivals' || allyHeroIds.length < 2) {
    return [];
  }

  const allySet = new Set(allyHeroIds);
  const active: TeamUpMeta[] = [];

  for (const teamUp of meta.bundle.teamUps) {
    if (!allySet.has(teamUp.anchorHeroId)) continue;
    const hasBeneficiary = teamUp.beneficiaryHeroIds.some((id) => allySet.has(id));
    if (hasBeneficiary) {
      active.push(teamUp);
    }
  }

  return active;
}

/**
 * Avalia quais Team-Ups um herói candidato ativa ou fortalece junto aos outros aliados já escolhidos.
 * Dá bônus real tanto quando o candidato entra como beneficiado quanto como âncora.
 */
export function evaluateCandidateTeamUps(
  candidateHeroId: string,
  otherAllyHeroIds: readonly string[],
  meta: IndexedGameMeta,
): CandidateTeamUpBonus {
  if (meta.bundle.game !== 'marvel-rivals' || otherAllyHeroIds.length === 0) {
    return { bonus: 0, teamUpNames: [], topReason: null };
  }

  const related = meta.teamUpsByHeroId.get(candidateHeroId);
  if (!related || related.length === 0) {
    return { bonus: 0, teamUpNames: [], topReason: null };
  }

  const allySet = new Set(otherAllyHeroIds);
  let totalBonus = 0;
  let bestTeamUp: TeamUpMeta | null = null;
  let bestSingleBonus = 0;
  const teamUpNames: string[] = [];

  for (const teamUp of related) {
    let activated = false;
    let effectiveBonus = 0;

    if (teamUp.anchorHeroId === candidateHeroId) {
      const matchingBeneficiaries = teamUp.beneficiaryHeroIds.filter((id) => allySet.has(id));
      if (matchingBeneficiaries.length > 0) {
        activated = true;
        // Bônus escala levemente se ativar para 2 beneficiados ao mesmo tempo
        effectiveBonus = teamUp.synergyBonus + (matchingBeneficiaries.length - 1) * 6;
      }
    } else if (
      teamUp.beneficiaryHeroIds.includes(candidateHeroId) &&
      allySet.has(teamUp.anchorHeroId)
    ) {
      activated = true;
      effectiveBonus = teamUp.synergyBonus;
    }

    if (activated) {
      totalBonus += effectiveBonus;
      teamUpNames.push(teamUp.name);
      if (effectiveBonus > bestSingleBonus) {
        bestSingleBonus = effectiveBonus;
        bestTeamUp = teamUp;
      }
    }
  }

  return {
    bonus: Math.min(45, totalBonus),
    teamUpNames,
    topReason: bestTeamUp ? `+Ativa Team-Up ${bestTeamUp.name}` : null,
  };
}
