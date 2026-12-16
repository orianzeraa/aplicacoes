import { Check, KeyRound, Keyboard, Layers, RotateCcw, Save, Sliders } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GameId } from '../../../shared/schemas/common.schema';
import {
  DEFAULT_SCORING_WEIGHTS,
  type ScoringWeights,
} from '../../../shared/schemas/engine.schema';
import { useOutpickStore } from '../../store/use-outpick.store';

export function SettingsPage() {
  const settings = useOutpickStore((s) => s.settings);
  const updateSettings = useOutpickStore((s) => s.updateSettings);

  const [defaultGame, setDefaultGame] = useState<GameId>('marvel-rivals');
  const [hotkeyToggleOverlay, setHotkeyToggleOverlay] = useState('Alt+X');
  const [hotkeyToggleInteractive, setHotkeyToggleInteractive] = useState('Alt+I');
  const [overlayEnabled, setOverlayEnabled] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(0.9);
  const [poolBoostMultiplier, setPoolBoostMultiplier] = useState(1.0);
  const [marvelRivalsApiKey, setMarvelRivalsApiKey] = useState('');
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_SCORING_WEIGHTS);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDefaultGame(settings.defaultGame);
    setHotkeyToggleOverlay(settings.hotkeyToggleOverlay);
    setHotkeyToggleInteractive(settings.hotkeyToggleInteractive);
    setOverlayEnabled(settings.overlayEnabled);
    setOverlayOpacity(settings.overlayOpacity);
    setPoolBoostMultiplier(settings.poolBoostMultiplier);
    setMarvelRivalsApiKey(settings.marvelRivalsApiKey ?? '');
    setWeights(settings.scoringWeights);
  }, [settings]);

  const weightSumPercent = Math.round(
    (weights.counter +
      weights.synergy +
      weights.mapWinRate +
      weights.metaTier +
      weights.userPool) *
      100,
  );
  const weightsValid = weightSumPercent === 100;

  const updateWeightPct = (key: keyof ScoringWeights, pct: number) => {
    setWeights((prev) => ({ ...prev, [key]: Math.round(pct) / 100 }));
  };

  const handleSave = async () => {
    if (!weightsValid) return;
    await updateSettings({
      defaultGame,
      hotkeyToggleOverlay: hotkeyToggleOverlay.trim() || 'Alt+X',
      hotkeyToggleInteractive: hotkeyToggleInteractive.trim() || 'Alt+I',
      overlayEnabled,
      overlayOpacity,
      poolBoostMultiplier,
      marvelRivalsApiKey: marvelRivalsApiKey.trim() || null,
      scoringWeights: weights,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="max-w-4xl space-y-5">
      {/* Overlay & Hotkeys */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-cyan-300">
          <Layers className="h-4 w-4" />
          Overlay In-Game &amp; Atalhos Globais
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-slate-400">Jogo Padrão ao Abrir</label>
            <select
              value={defaultGame}
              onChange={(e) => setDefaultGame(e.target.value as GameId)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-2 text-sm text-slate-100"
            >
              <option value="marvel-rivals">Marvel Rivals</option>
              <option value="overwatch">Overwatch</option>
            </select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5">
            <div>
              <div className="text-sm font-medium text-slate-100">Ativar Overlay In-Game</div>
              <div className="text-[11px] text-slate-500">
                Click-through por padrão para nunca roubar cliques
              </div>
            </div>
            <input
              type="checkbox"
              checked={overlayEnabled}
              onChange={(e) => setOverlayEnabled(e.target.checked)}
              className="h-4 w-4 accent-cyan-500"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Keyboard className="h-3.5 w-3.5" />
              Mostrar / Ocultar Overlay
            </label>
            <input
              type="text"
              value={hotkeyToggleOverlay}
              onChange={(e) => setHotkeyToggleOverlay(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Keyboard className="h-3.5 w-3.5" />
              Alternar Click-Through / Interativo
            </label>
            <input
              type="text"
              value={hotkeyToggleInteractive}
              onChange={(e) => setHotkeyToggleInteractive(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-2 font-mono text-sm text-slate-100"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Opacidade do Overlay</span>
            <span className="font-mono font-bold text-cyan-300">
              {Math.round(overlayOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={30}
            max={100}
            value={Math.round(overlayOpacity * 100)}
            onChange={(e) => setOverlayOpacity(Number(e.target.value) / 100)}
            className="mt-1.5 w-full accent-cyan-500"
          />
        </div>
      </section>

      {/* Calibração do Motor de Recomendação */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-cyan-300">
            <Sliders className="h-4 w-4" />
            Calibração do Scoring Engine
          </h2>
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${
                weightsValid
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              Soma: {weightSumPercent}% {weightsValid ? '(OK)' : '(Deve somar 100%)'}
            </span>
            <button
              type="button"
              onClick={() => {
                setWeights(DEFAULT_SCORING_WEIGHTS);
                setPoolBoostMultiplier(1.0);
              }}
              className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-xs text-slate-400 hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
              Padrão
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['counter', 'CounterScore (Matchups)'],
              ['synergy', 'SynergyScore (Sinergia & Team-Ups)'],
              ['mapWinRate', 'MapWinRateScore (Mapa & Geometria)'],
              ['metaTier', 'MetaTierScore (Força do Patch)'],
              ['userPool', 'UserPoolBonus (Sua Hero Pool)'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">{label}</span>
                <span className="font-mono font-bold text-cyan-300">
                  {Math.round(weights[key] * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                step={5}
                value={Math.round(weights[key] * 100)}
                onChange={(e) => updateWeightPct(key, Number(e.target.value))}
                className="mt-2 w-full accent-cyan-500"
              />
            </div>
          ))}

          <div className="rounded-lg border border-slate-800 bg-[#0B0E14] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Multiplicador da Minha Hero Pool</span>
              <span className="font-mono font-bold text-amber-300">
                {poolBoostMultiplier.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              step={10}
              value={Math.round(poolBoostMultiplier * 100)}
              onChange={(e) => setPoolBoostMultiplier(Number(e.target.value) / 100)}
              className="mt-2 w-full accent-amber-400"
            />
          </div>
        </div>
      </section>

      {/* Chaves de API Opcionais */}
      <section className="rounded-xl border border-slate-800 bg-[#131823] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-cyan-300">
          <KeyRound className="h-4 w-4" />
          Integrações de Dados (Opcional)
        </h2>
        <p className="text-xs text-slate-400">
          A OverFast API (Overwatch) é pública e não exige chave. Para consultar perfis públicos da
          MarvelRivalsAPI, informe sua chave abaixo — sem ela, o Outpick opera 100% offline com os
          datasets locais.
        </p>
        <div>
          <label className="text-xs font-medium text-slate-400">
            MarvelRivalsAPI Key (`x-api-key`)
          </label>
          <input
            type="password"
            value={marvelRivalsApiKey}
            onChange={(e) => setMarvelRivalsApiKey(e.target.value)}
            placeholder="Opcional — armazenada apenas no SQLite local"
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0E14] px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600"
          />
        </div>
      </section>

      {/* Salvar */}
      <div className="flex items-center justify-end gap-3">
        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <Check className="h-4 w-4" />
            Configurações salvas no SQLite!
          </span>
        )}
        <button
          type="button"
          disabled={!weightsValid}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-bold text-[#0B0E14] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Save className="h-4 w-4" />
          Salvar Configurações
        </button>
      </div>
    </div>
  );
}
