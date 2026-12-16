import { describe, expect, it } from 'vitest';
import { MetaLoader } from '../../src/core/engine/meta-loader';
import { evaluateTacticalAlerts } from '../../src/core/engine/tactical-alerts.engine';

describe('TacticalAlertEngine (Rule Engine de Composição)', () => {
  const metaLoader = new MetaLoader();

  it('emite alerta crítico de ameaça aérea sem resposta e limpa quando entra um hitscan', () => {
    const mrMeta = metaLoader.loadGameMeta('marvel-rivals');

    const withoutHitscan = evaluateTacticalAlerts({
      meta: mrMeta,
      allyHeroIds: ['doctor-strange', 'groot', 'spider-man', 'scarlet-witch', 'cloak-and-dagger', 'loki'],
      enemyHeroIds: ['iron-man', 'storm', 'hulk', 'magneto', 'luna-snow', 'mantis'],
      bannedHeroIds: [],
      map: mrMeta.mapById.get('spider-islands') ?? null,
      allyArchetype: 'brawl',
      roleFilter: 'duelist',
    });

    const airAlert = withoutHitscan.find((a) => a.code === 'UNCONTESTED_AIR_THREAT');
    expect(airAlert).toBeDefined();
    expect(airAlert?.severity).toBe('critical');
    expect(airAlert?.suggestedHeroIds.length).toBeGreaterThan(0);

    const withHitscan = evaluateTacticalAlerts({
      meta: mrMeta,
      allyHeroIds: ['doctor-strange', 'groot', 'hela', 'scarlet-witch', 'cloak-and-dagger', 'loki'],
      enemyHeroIds: ['iron-man', 'storm', 'hulk', 'magneto', 'luna-snow', 'mantis'],
      bannedHeroIds: [],
      map: mrMeta.mapById.get('spider-islands') ?? null,
      allyArchetype: 'poke',
      roleFilter: 'duelist',
    });

    expect(withHitscan.find((a) => a.code === 'UNCONTESTED_AIR_THREAT')).toBeUndefined();
  });

  it('emite alerta de falta de anti-dive contra composição pesada em dive', () => {
    const mrMeta = metaLoader.loadGameMeta('marvel-rivals');

    const alerts = evaluateTacticalAlerts({
      meta: mrMeta,
      allyHeroIds: ['doctor-strange', 'groot', 'iron-man', 'the-punisher', 'luna-snow', 'adam-warlock'],
      enemyHeroIds: ['venom', 'hulk', 'spider-man', 'wolverine', 'mantis', 'rocket-raccoon'],
      bannedHeroIds: [],
      map: mrMeta.mapById.get('shin-shibuya') ?? null,
      allyArchetype: 'poke',
      roleFilter: 'duelist',
    });

    const diveAlert = alerts.find((a) => a.code === 'LOW_ANTI_DIVE');
    expect(diveAlert).toBeDefined();
    expect(diveAlert?.severity).toBe('critical');
    expect(diveAlert?.suggestedHeroIds).toContain('namor');
  });

  it('emite alerta de baixa pressão em escudos/tanques quando inimigo tem dupla barreira', () => {
    const mrMeta = metaLoader.loadGameMeta('marvel-rivals');

    const alerts = evaluateTacticalAlerts({
      meta: mrMeta,
      allyHeroIds: ['venom', 'spider-man', 'hela', 'scarlet-witch', 'luna-snow', 'mantis'],
      enemyHeroIds: ['doctor-strange', 'magneto', 'groot', 'hela', 'luna-snow', 'loki'],
      bannedHeroIds: [],
      map: null,
      allyArchetype: 'dive',
      roleFilter: 'duelist',
    });

    const shieldAlert = alerts.find((a) => a.code === 'LOW_SHIELD_TANK_PRESSURE');
    expect(shieldAlert).toBeDefined();
    expect(shieldAlert?.severity).toBe('critical');
  });

  it('emite alerta de falta de cleanse contra Ana/CC pesado no Overwatch', () => {
    const owMeta = metaLoader.loadGameMeta('overwatch');

    const alerts = evaluateTacticalAlerts({
      meta: owMeta,
      allyHeroIds: ['reinhardt', 'cassidy', 'ashe', 'baptiste', 'lucio'],
      enemyHeroIds: ['orisa', 'cassidy', 'widowmaker', 'ana', 'brigitte'],
      bannedHeroIds: [],
      map: owMeta.mapById.get('kings-row') ?? null,
      allyArchetype: 'brawl',
      roleFilter: 'support',
    });

    const cleanseAlert = alerts.find((a) => a.code === 'LOW_BURST_HEAL_OR_CLEANSE');
    expect(cleanseAlert).toBeDefined();
    expect(cleanseAlert?.suggestedHeroIds).toContain('kiriko');
  });

  it('emite alerta de falta de função essencial quando o time não tem suporte', () => {
    const owMeta = metaLoader.loadGameMeta('overwatch');

    const alerts = evaluateTacticalAlerts({
      meta: owMeta,
      allyHeroIds: ['reinhardt', 'reaper', 'cassidy', 'ashe', 'genji'],
      enemyHeroIds: ['winston', 'tracer', 'echo', 'ana', 'kiriko'],
      bannedHeroIds: [],
      map: null,
      allyArchetype: 'brawl',
      roleFilter: null,
    });

    const missingRole = alerts.find((a) => a.code === 'MISSING_CORE_ROLE');
    expect(missingRole).toBeDefined();
    expect(missingRole?.severity).toBe('critical');
  });
});
