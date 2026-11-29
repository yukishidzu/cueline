import type { TourConfig } from '@cueline/schema';
import type { ContextSchemaEntry, Cueline, CuelineContext, CuelineEvent } from './types';

export interface CuelineBridgeV1 {
  readonly protocolVersion: 1;
  readonly coreVersion: string;
  getRegisteredTours(): Array<{ id: string; version: number; config: TourConfig }>;
  getHostMetadata(): {
    contextSchema: ContextSchemaEntry[];
    currentContext: CuelineContext;
    registeredActions: string[];
    registeredIcons: string[];
  };
  getState(): ReturnType<Cueline['getState']>;
  previewConfig(config: TourConfig, stepIndex?: number): void;
  goToStep(stepIndex: number): void;
  stop(): void;
  subscribe(listener: (event: CuelineEvent) => void): () => void;
}

declare global {
  interface Window {
    __CUELINE_BRIDGE__?: CuelineBridgeV1;
  }
}

export function installCuelineBridge(cueline: Cueline): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const bridge: CuelineBridgeV1 = {
    protocolVersion: 1,
    coreVersion: '0.1.0-alpha.0',
    getRegisteredTours: () => cueline.getRegisteredTours().map((config) => ({ id: config.id, version: config.version, config })),
    getHostMetadata: () => ({
      contextSchema: cueline.options.contextSchema ?? [],
      currentContext: cueline.getContext(),
      registeredActions: Object.keys(cueline.options.actions ?? {}),
      registeredIcons: Object.keys(cueline.options.icons ?? {}),
    }),
    getState: () => cueline.getState(),
    previewConfig: (config, stepIndex = 0) => void cueline.preview(config, stepIndex),
    goToStep: (stepIndex) => void cueline.goToStep(stepIndex),
    stop: () => cueline.stop(),
    subscribe: (listener) => cueline.on(listener),
  };
  window.__CUELINE_BRIDGE__ = bridge;
  return () => {
    if (window.__CUELINE_BRIDGE__ === bridge) delete window.__CUELINE_BRIDGE__;
  };
}
