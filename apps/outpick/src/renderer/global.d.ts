import type { OutpickBridgeApi } from '../shared/ipc/contracts';

declare global {
  interface Window {
    outpick?: OutpickBridgeApi;
  }
}

export {};
