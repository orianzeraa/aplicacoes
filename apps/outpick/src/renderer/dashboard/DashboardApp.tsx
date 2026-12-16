import {
  Activity,
  BarChart3,
  Eye,
  EyeOff,
  FlaskConical,
  Settings,
  ShieldCheck,
  Star,
  Swords,
} from 'lucide-react';
import { useEffect } from 'react';
import { isRunningInElectron } from '../services/outpick-client';
import { type DashboardTab, useOutpickStore } from '../store/use-outpick.store';
import { HeroPoolHistoryPage } from './pages/HeroPoolHistoryPage';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { MetaTierListPage } from './pages/MetaTierListPage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulatorPage } from './pages/SimulatorPage';

const NAV_ITEMS: Array<{ id: DashboardTab; label: string; icon: typeof Activity }> = [
  { id: 'live', label: 'Partida Ao Vivo', icon: Activity },
  { id: 'simulator', label: 'Simulador & Counter Picker', icon: FlaskConical },
  { id: 'meta', label: 'Meta & Tier List', icon: BarChart3 },
  { id: 'pool', label: 'Hero Pool & Histórico', icon: Star },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export function DashboardApp() {
  const bootstrap = useOutpickStore((s) => s.bootstrap);
  const initialized = useOutpickStore((s) => s.initialized);
  const activeTab = useOutpickStore((s) => s.activeTab);
  const setActiveTab = useOutpickStore((s) => s.setActiveTab);
  const snapshot = useOutpickStore((s) => s.snapshot);
  const settings = useOutpickStore((s) => s.settings);
  const toggleOverlay = useOutpickStore((s) => s.toggleOverlay);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void bootstrap().then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [bootstrap]);

  const overlayVisible = snapshot?.overlayMode.visible ?? true;
  const isLive = snapshot?.liveMatch.isGameRunning ?? false;

  return (
    <div className="flex h-screen overflow-hidden bg-[#0B0E14] text-slate-100">
      {/* Sidebar de navegação */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800/90 bg-[#0E131D]">
        <div className="flex items-center gap-2.5 border-b border-slate-800/90 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
            <Swords className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-slate-50">OUTPICK</div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
              Tactical Assistant
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'live' && isLive && (
                  <span className="ml-auto h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Rodapé de status do Overlay e Conformidade */}
        <div className="space-y-2.5 border-t border-slate-800/90 p-3">
          <button
            type="button"
            onClick={() => void toggleOverlay()}
            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              overlayVisible
                ? 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200'
                : 'border-slate-800 bg-[#0B0E14] text-slate-400'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {overlayVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              Overlay {overlayVisible ? 'Visível' : 'Oculto'}
            </span>
            <kbd className="rounded bg-[#0B0E14] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {settings?.hotkeyToggleOverlay ?? 'Alt+X'}
            </kbd>
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-300/90">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              GEP Seguro · {snapshot?.gepMode === 'gep' ? 'Overwolf Ao Vivo' : 'Modo Simulador'}
            </span>
          </div>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-slate-800/90 bg-[#0E131D]/70 px-6 py-3.5">
          <h1 className="text-lg font-bold text-slate-50">
            {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
          </h1>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            {!isRunningInElectron() && (
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                Prévia Web (Sem IPC Electron)
              </span>
            )}
            <span className="font-mono text-[11px] text-slate-500">
              {settings?.hotkeyToggleInteractive ?? 'Alt+I'} Interativo
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {!initialized ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Inicializando Outpick...
            </div>
          ) : (
            <>
              {activeTab === 'live' && <LiveMatchPage />}
              {activeTab === 'simulator' && <SimulatorPage />}
              {activeTab === 'meta' && <MetaTierListPage />}
              {activeTab === 'pool' && <HeroPoolHistoryPage />}
              {activeTab === 'settings' && <SettingsPage />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
