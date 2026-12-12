import type { CuelineBundleConfig, TourConfig } from '@cueline/schema';
import type {
  ContextSchemaEntry,
  Cueline,
  CuelineContext,
  CuelineEvent,
  CuelineOptions,
  StartOptions,
  TourProgress,
} from './types';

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
  getOptions(): Pick<
    CuelineOptions,
    'locale' | 'theme' | 'style' | 'defaults' | 'labels' | 'keyboard' | 'closeOnEscape'
  >;
  previewConfig(config: TourConfig, stepIndex?: number): void;
  startTour(tourId: string, options?: StartOptions): Promise<boolean>;
  registerTour(config: TourConfig | TourConfig[] | CuelineBundleConfig): () => void;
  configure(options: Partial<CuelineOptions>): void;
  setContext(context: Partial<CuelineContext>): void;
  setLocale(locale: 'en' | 'ru'): void;
  getProgress(tourId: string): Promise<TourProgress | null>;
  resetProgress(tourId?: string): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  goToStep(stepIndex: number): void;
  skip(): Promise<void>;
  stop(): void;
  setStudioActive?: (active: boolean) => void;
  isStudioActive?: () => boolean;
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
    coreVersion: '0.2.0',
    getRegisteredTours: () =>
      cueline.getRegisteredTours().map((config) => ({ id: config.id, version: config.version, config })),
    getHostMetadata: () => ({
      contextSchema: cueline.options.contextSchema ?? [],
      currentContext: cueline.getContext(),
      registeredActions: Object.keys(cueline.options.actions ?? {}),
      registeredIcons: Object.keys(cueline.options.icons ?? {}),
    }),
    getState: () => cueline.getState(),
    getOptions: () => ({
      locale: cueline.options.locale,
      theme: cueline.options.theme,
      style: cueline.options.style,
      defaults: cueline.options.defaults,
      labels: cueline.options.labels,
      keyboard: cueline.options.keyboard,
      closeOnEscape: cueline.options.closeOnEscape,
    }),
    previewConfig: (config, stepIndex = 0) => void cueline.preview(config, stepIndex),
    startTour: (tourId, options) => cueline.start(tourId, options),
    registerTour: (config) => cueline.register(config),
    configure: (options) => cueline.configure(options),
    setContext: (context) => cueline.setContext(context),
    setLocale: (locale) => cueline.setLocale(locale),
    getProgress: (tourId) => cueline.getProgress(tourId),
    resetProgress: (tourId) => cueline.resetProgress(tourId),
    next: () => cueline.next(),
    previous: () => cueline.previous(),
    goToStep: (stepIndex) => void cueline.goToStep(stepIndex),
    skip: () => cueline.skip(),
    stop: () => cueline.stop(),
    setStudioActive: (active) => cueline.setStudioActive(active),
    isStudioActive: () => cueline.isStudioActive(),
    subscribe: (listener) => cueline.on(listener),
  };
  window.__CUELINE_BRIDGE__ = bridge;
  window.dispatchEvent(new CustomEvent('cueline:bridge-ready'));
  return () => {
    if (window.__CUELINE_BRIDGE__ === bridge) {
      delete window.__CUELINE_BRIDGE__;
      window.dispatchEvent(new CustomEvent('cueline:bridge-disposed'));
    }
  };
}
