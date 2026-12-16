import { describe, expect, it } from 'vitest';
import { MetaLoader, normalizeLookupKey } from '../../src/core/engine/meta-loader';

describe('Datasets iniciais de Meta (Marvel Rivals e Overwatch)', () => {
  const loader = new MetaLoader();

  it('valida dataset de Marvel Rivals com >= 15 herois, >= 6 mapas, Team-Ups e aliases PT/EN', () => {
    const mr = loader.loadGameMeta('marvel-rivals');

    expect(mr.bundle.heroes.length).toBeGreaterThanOrEqual(15);
    expect(mr.bundle.maps.length).toBeGreaterThanOrEqual(6);
    expect(mr.bundle.teamUps.length).toBeGreaterThanOrEqual(5);
    expect(mr.bundle.counters.length).toBeGreaterThanOrEqual(20);

    // Busca por apelidos em PT/EN
    expect(mr.heroByNormalizedName.get(normalizeLookupKey('Homem de Ferro'))?.id).toBe('iron-man');
    expect(mr.heroByNormalizedName.get(normalizeLookupKey('Doutor Estranho'))?.id).toBe(
      'doctor-strange',
    );
    expect(mr.heroByNormalizedName.get(normalizeLookupKey('Miranha'))?.id).toBe('spider-man');

    // Integridade referencial de counters e Team-Ups
    for (const entry of mr.bundle.counters) {
      expect(mr.heroById.has(entry.heroId), `Hero desconhecido: ${entry.heroId}`).toBe(true);
      expect(mr.heroById.has(entry.targetHeroId), `Alvo desconhecido: ${entry.targetHeroId}`).toBe(
        true,
      );
    }

    for (const teamUp of mr.bundle.teamUps) {
      expect(mr.heroById.has(teamUp.anchorHeroId)).toBe(true);
      for (const beneficiary of teamUp.beneficiaryHeroIds) {
        expect(mr.heroById.has(beneficiary)).toBe(true);
      }
    }
  });

  it('valida dataset de Overwatch com >= 15 herois, >= 6 mapas (todos os modos) e aliases PT/EN', () => {
    const ow = loader.loadGameMeta('overwatch');

    expect(ow.bundle.heroes.length).toBeGreaterThanOrEqual(15);
    expect(ow.bundle.maps.length).toBeGreaterThanOrEqual(6);
    expect(ow.bundle.counters.length).toBeGreaterThanOrEqual(20);

    const modes = new Set(ow.bundle.maps.map((m) => m.mode));
    expect(modes.has('escort')).toBe(true);
    expect(modes.has('hybrid')).toBe(true);
    expect(modes.has('control')).toBe(true);
    expect(modes.has('push')).toBe(true);
    expect(modes.has('flashpoint')).toBe(true);
    expect(modes.has('clash')).toBe(true);

    // Busca por apelidos em PT/EN e IDs oficiais do GEP
    expect(ow.heroByNormalizedName.get(normalizeLookupKey('Winton'))?.id).toBe('winston');
    expect(ow.heroByNormalizedName.get(normalizeLookupKey('Soldado 76'))?.id).toBe('soldier-76');
    expect(ow.mapByGepId.get('212')?.id).toBe('kings-row');
    expect(ow.mapByGepId.get('3603')?.id).toBe('new-junk-city');

    for (const entry of ow.bundle.counters) {
      expect(ow.heroById.has(entry.heroId), `Hero desconhecido: ${entry.heroId}`).toBe(true);
      expect(ow.heroById.has(entry.targetHeroId), `Alvo desconhecido: ${entry.targetHeroId}`).toBe(
        true,
      );
    }
  });
});
