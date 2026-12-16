import type { OutpickBridgeApi } from '../../shared/ipc/contracts';
import { createBrowserDemoBridge } from './browser-demo-bridge';

let cachedBridge: OutpickBridgeApi | null = null;

export function getOutpickClient(): OutpickBridgeApi {
  if (typeof window !== 'undefined' && window.outpick) {
    return window.outpick;
  }
  if (!cachedBridge) {
    cachedBridge = createBrowserDemoBridge();
  }
  return cachedBridge;
}

export function isRunningInElectron(): boolean {
  return typeof window !== 'undefined' && Boolean(window.outpick);
}
