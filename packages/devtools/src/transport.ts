import type {
  ContextSchemaEntry,
  Cueline,
  CuelineContext,
  CuelineEvent,
  CuelineOptions,
  CuelineState,
  TourProgress,
} from '@cueline/core';
import type { CuelineBridgeV1 } from '@cueline/core/devtools';
import type { CuelineBundleConfig, CuelineFileConfig, TourConfig, TourStep } from '@cueline/schema';
import { analyzeElement, ElementPickerOverlay, isDevtoolsOrCuelineNode, testSelector } from './inspector';
import type { InspectedElementInfo, PickSessionOptions } from './inspector';

export interface ConfigFileEntry {
  path: string;
  format: 'yaml' | 'json';
  isBundle: boolean;
  config: CuelineFileConfig;
}

export interface SaveConfigPayload {
  path: string;
  format?: 'yaml' | 'json';
  config: CuelineFileConfig;
}

export interface AttachStepPayload {
  path: string;
  tourId: string;
  tourMode?: 'tour' | 'coach' | 'beacons';
  action: 'new-step' | 'replace-target' | 'add-multi-target';
  stepIndex?: number;
  step?: TourStep;
  selector?: string;
  createAsBundle?: boolean;
}

export interface UploadMediaPayload {
  filename: string;
  dataUrl: string;
}

export interface DevtoolsSnapshot {
  connected: boolean;
  viteConnected: boolean;
  pageOrigin?: string;
  tours: TourConfig[];
  state: CuelineState;
  hostMetadata: {
    contextSchema: ContextSchemaEntry[];
    currentContext: CuelineContext;
    registeredActions: string[];
    registeredIcons: string[];
  };
  options: Pick<
    CuelineOptions,
    'locale' | 'theme' | 'style' | 'defaults' | 'labels' | 'keyboard' | 'closeOnEscape'
  >;
  progress: Record<string, TourProgress | null>;
  files: ConfigFileEntry[];
}

export interface DevtoolsTransport {
  readonly surface: 'in-page' | 'extension';
  getSnapshot(): Promise<DevtoolsSnapshot>;
  pickElement(): Promise<InspectedElementInfo | null>;
  pickElements(options?: PickSessionOptions): Promise<InspectedElementInfo[] | null>;
  getPickSessionState?(): Promise<{ active: boolean; items: InspectedElementInfo[]; version: number }>;
  finishPick(): Promise<InspectedElementInfo[] | null>;
  cancelPick(): void;
  inspectSelector(selector: string): Promise<{ valid: boolean; count: number; info: InspectedElementInfo | null }>;
  highlightSelector(selector: string | null): Promise<void>;
  previewTour(config: TourConfig, stepIndex?: number): Promise<void>;
  startTour(tourId: string, onlyNew?: boolean): Promise<void>;
  stopTour(): Promise<void>;
  stepControl(action: 'next' | 'prev' | 'skip' | number): Promise<void>;
  registerOrUpdateTour(config: TourConfig | CuelineBundleConfig): Promise<void>;
  setStudioActive?(active: boolean): Promise<void>;
  configureEngine(options: Partial<CuelineOptions>): Promise<void>;
  setContext(context: Partial<CuelineContext>): Promise<void>;
  resetProgress(tourId?: string): Promise<void>;
  saveConfigFile(payload: SaveConfigPayload): Promise<{ ok: boolean; path?: string; error?: string }>;
  attachToConfigFile(payload: AttachStepPayload): Promise<{ ok: boolean; path?: string; config?: CuelineFileConfig; error?: string }>;
  uploadMedia(payload: UploadMediaPayload): Promise<{ ok: boolean; src?: string; error?: string }>;
  onUpdate(listener: (event?: CuelineEvent) => void): () => void;
  onElementSelected(listener: (info: InspectedElementInfo, source: 'picker' | 'devtools-elements') => void): () => void;
  onMultiPickProgress?(listener: (items: InspectedElementInfo[]) => void): () => void;
  destroy(): void;
}

const emptySnapshot = (): DevtoolsSnapshot => ({
  connected: false,
  viteConnected: false,
  tours: [],
  state: {
    activeTourId: null,
    mode: null,
    stepIndex: -1,
    activeStepNumber: 0,
    eligibleStepsCount: 0,
    isRunning: false,
    isPreview: false,
  },
  hostMetadata: {
    contextSchema: [],
    currentContext: {},
    registeredActions: [],
    registeredIcons: [],
  },
  options: {},
  progress: {},
  files: [],
});

export function createInPageTransport(explicitEngine?: Cueline): DevtoolsTransport {
  const picker = new ElementPickerOverlay();
  const updateListeners = new Set<(event?: CuelineEvent) => void>();
  const elementListeners = new Set<(info: InspectedElementInfo, source: 'picker' | 'devtools-elements') => void>();
  const multiPickListeners = new Set<(items: InspectedElementInfo[]) => void>();
  let bridgeUnsubscribe: (() => void) | null = null;
  let viteStatus: boolean | null = null;

  const getBridge = (): CuelineBridgeV1 | null => {
    if (typeof window === 'undefined') return null;
    if (window.__CUELINE_BRIDGE__) return window.__CUELINE_BRIDGE__;
    return null;
  };

  const bindBridge = () => {
    bridgeUnsubscribe?.();
    bridgeUnsubscribe = null;
    if (explicitEngine) {
      bridgeUnsubscribe = explicitEngine.on((event) => {
        for (const fn of updateListeners) fn(event);
      });
      return;
    }
    const bridge = getBridge();
    if (bridge) {
      bridgeUnsubscribe = bridge.subscribe((event) => {
        for (const fn of updateListeners) fn(event);
      });
    }
  };

  const onBridgeReady = () => {
    bindBridge();
    for (const fn of updateListeners) fn();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('cueline:bridge-ready', onBridgeReady);
    window.addEventListener('cueline:bridge-disposed', onBridgeReady);
    bindBridge();
  }

  const fetchFiles = async (): Promise<{ connected: boolean; files: ConfigFileEntry[] }> => {
    if (typeof fetch === 'undefined' || typeof window === 'undefined') return { connected: false, files: [] };
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      return { connected: false, files: [] };
    }
    if (viteStatus === false) return { connected: false, files: [] };
    try {
      const response = await fetch('/__cueline/api/files', { headers: { Accept: 'application/json' } });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
        viteStatus = false;
        return { connected: false, files: [] };
      }
      const data = (await response.json()) as { ok?: boolean; files?: ConfigFileEntry[] };
      if (!data?.ok) {
        viteStatus = false;
        return { connected: false, files: [] };
      }
      viteStatus = true;
      return { connected: true, files: data.files ?? [] };
    } catch {
      viteStatus = false;
      return { connected: false, files: [] };
    }
  };

  return {
    surface: 'in-page',
    async getSnapshot() {
      const bridge = getBridge();
      const vite = await fetchFiles();
      const pageOrigin = typeof window !== 'undefined' && window.location.origin !== 'null'
        ? window.location.origin
        : undefined;
      if (!explicitEngine && !bridge) {
        return { ...emptySnapshot(), pageOrigin, viteConnected: vite.connected, files: vite.files };
      }
      const tours = explicitEngine
        ? explicitEngine.getRegisteredTours()
        : bridge!.getRegisteredTours().map((entry) => entry.config);
      const progress: Record<string, TourProgress | null> = {};
      for (const tour of tours) {
        progress[tour.id] = explicitEngine
          ? await explicitEngine.getProgress(tour.id)
          : bridge?.getProgress
            ? await bridge.getProgress(tour.id)
            : null;
      }
      return {
        connected: true,
        viteConnected: vite.connected,
        pageOrigin,
        tours,
        state: explicitEngine ? explicitEngine.getState() : bridge!.getState(),
        hostMetadata: explicitEngine
          ? {
              contextSchema: explicitEngine.options.contextSchema ?? [],
              currentContext: explicitEngine.getContext(),
              registeredActions: Object.keys(explicitEngine.options.actions ?? {}),
              registeredIcons: Object.keys(explicitEngine.options.icons ?? {}),
            }
          : bridge!.getHostMetadata(),
        options: explicitEngine
          ? {
              locale: explicitEngine.options.locale,
              theme: explicitEngine.options.theme,
              style: explicitEngine.options.style,
              defaults: explicitEngine.options.defaults,
              labels: explicitEngine.options.labels,
              keyboard: explicitEngine.options.keyboard,
              closeOnEscape: explicitEngine.options.closeOnEscape,
            }
          : bridge?.getOptions?.() ?? {},
        progress,
        files: vite.files,
      };
    },

    async pickElement() {
      const info = await picker.pick();
      if (info) {
        for (const fn of elementListeners) fn(info, 'picker');
      }
      return info;
    },

    async pickElements(options = {}) {
      const items = await picker.startPickSession({
        ...options,
        onUpdate: (updated) => {
          options.onUpdate?.(updated);
          for (const fn of multiPickListeners) fn(updated);
        },
      });
      if (items?.[0]) {
        for (const fn of elementListeners) fn(items[0], 'picker');
      }
      return items;
    },

    async getPickSessionState() {
      return picker.getSessionState();
    },

    async finishPick() {
      return picker.finishPick();
    },

    cancelPick() {
      picker.cancelPick();
    },

    async inspectSelector(selector: string) {
      const tested = testSelector(selector);
      if (!tested.valid) return { valid: false, count: 0, info: null };
      let first: Element | null = null;
      try {
        first = Array.from(document.querySelectorAll(selector)).find((el) => !isDevtoolsOrCuelineNode(el)) ?? null;
      } catch {
        first = null;
      }
      return {
        valid: true,
        count: tested.count,
        info: first ? analyzeElement(first) : null,
      };
    },

    async highlightSelector(selector: string | null) {
      picker.highlightSelector(selector);
    },

    async previewTour(config: TourConfig, stepIndex = 0) {
      if (explicitEngine) await explicitEngine.preview(config, stepIndex);
      else getBridge()?.previewConfig(config, stepIndex);
    },

    async startTour(tourId: string, onlyNew = false) {
      if (explicitEngine) await explicitEngine.start(tourId, { onlyNew });
      else await getBridge()?.startTour?.(tourId, { onlyNew });
    },

    async stopTour() {
      if (explicitEngine) explicitEngine.stop();
      else getBridge()?.stop();
    },

    async stepControl(action) {
      if (typeof action === 'number') {
        if (explicitEngine) await explicitEngine.goToStep(action);
        else getBridge()?.goToStep(action);
      } else if (action === 'next') {
        if (explicitEngine) await explicitEngine.next();
        else await getBridge()?.next?.();
      } else if (action === 'prev') {
        if (explicitEngine) await explicitEngine.previous();
        else await getBridge()?.previous?.();
      } else {
        if (explicitEngine) await explicitEngine.skip();
        else await getBridge()?.skip?.();
      }
    },

    async registerOrUpdateTour(config) {
      if (explicitEngine) explicitEngine.register(config);
      else getBridge()?.registerTour?.(config);
      for (const fn of updateListeners) fn();
    },

    async setStudioActive(active) {
      if (explicitEngine) explicitEngine.setStudioActive(active);
      else getBridge()?.setStudioActive?.(active);
    },

    async configureEngine(options) {
      if (explicitEngine) explicitEngine.configure(options);
      else getBridge()?.configure?.(options);
      for (const fn of updateListeners) fn();
    },

    async setContext(context) {
      if (explicitEngine) explicitEngine.setContext(context);
      else getBridge()?.setContext?.(context);
      for (const fn of updateListeners) fn();
    },

    async resetProgress(tourId) {
      if (explicitEngine) await explicitEngine.resetProgress(tourId);
      else await getBridge()?.resetProgress?.(tourId);
      for (const fn of updateListeners) fn();
    },

    async saveConfigFile(payload) {
      try {
        const res = await fetch('/__cueline/api/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { ok: boolean; path?: string; error?: string };
        if (data.ok) {
          viteStatus = true;
          for (const fn of updateListeners) fn();
        }
        return data;
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Vite server is not connected' };
      }
    },

    async attachToConfigFile(payload) {
      try {
        const res = await fetch('/__cueline/api/attach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as { ok: boolean; path?: string; config?: CuelineFileConfig; error?: string };
        if (data.ok && data.config) {
          viteStatus = true;
          if (explicitEngine) explicitEngine.register(data.config);
          else getBridge()?.registerTour?.(data.config);
          for (const fn of updateListeners) fn();
        }
        return data;
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Vite server is not connected' };
      }
    },

    async uploadMedia(payload) {
      const isSafeRasterDataUrl = /^data:image\/(png|jpeg|jpg|gif|webp|avif);base64,[a-zA-Z0-9+/=]+$/.test(payload.dataUrl);
      if (viteStatus !== false && typeof fetch !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
        try {
          const res = await fetch('/__cueline/api/media', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
            const data = (await res.json()) as { ok: boolean; src?: string; error?: string };
            if (data.ok && data.src) return data;
          }
        } catch {
          // Fall back to safe inline raster data URL if Vite server is unavailable
        }
      }
      if (isSafeRasterDataUrl && payload.dataUrl.length <= 2_500_000) {
        return { ok: true, src: payload.dataUrl };
      }
      return { ok: false, error: 'Vite server unavailable or media exceeds 2 MB limit for inline embedding' };
    },

    onUpdate(listener) {
      updateListeners.add(listener);
      return () => updateListeners.delete(listener);
    },

    onElementSelected(listener) {
      elementListeners.add(listener);
      return () => elementListeners.delete(listener);
    },

    onMultiPickProgress(listener) {
      multiPickListeners.add(listener);
      return () => multiPickListeners.delete(listener);
    },

    destroy() {
      picker.destroy();
      bridgeUnsubscribe?.();
      if (typeof window !== 'undefined') {
        window.removeEventListener('cueline:bridge-ready', onBridgeReady);
        window.removeEventListener('cueline:bridge-disposed', onBridgeReady);
      }
      updateListeners.clear();
      elementListeners.clear();
      multiPickListeners.clear();
    },
  };
}
