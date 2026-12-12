import type { CuelineContext, CuelineEvent, CuelineOptions } from '@cueline/core';
import type {
  AttachStepPayload,
  DevtoolsSnapshot,
  DevtoolsTransport,
  InspectedElementInfo,
  PickSessionOptions,
  SaveConfigPayload,
  UploadMediaPayload,
} from '@cueline/devtools';
import type { CuelineBundleConfig, CuelineFileConfig, TourConfig } from '@cueline/schema';
import type { AgentPollBundle, PageAgentJob } from './page-agent';

export interface AgentBridge {
  ensureAgent(): Promise<void>;
  callAsync(method: keyof DevtoolsTransport, args: unknown[]): Promise<string>;
  callSync(method: 'cancelPick' | 'releaseStudio', args: unknown[]): Promise<void>;
  pollJob(jobId: string): Promise<PageAgentJob>;
  drainState(): Promise<AgentPollBundle>;
  inspectDollarZero(): Promise<{ info: InspectedElementInfo | null; matchingTours: Array<{ tourId: string; stepId: string }> }>;
  onDollarZeroChanged(listener: () => void): () => void;
  onTabChanged(listener: () => void): () => void;
}

export function createChromeDevtoolsBridge(): AgentBridge {
  let cachedBundle: string | null = null;
  const evalExpr = <T = unknown>(expression: string): Promise<T> =>
    new Promise((resolve, reject) => {
      chrome.devtools.inspectedWindow.eval<T>(expression, (result, exceptionInfo) => {
        if (exceptionInfo && (exceptionInfo.isError || exceptionInfo.isException)) {
          reject(new Error(exceptionInfo.description || exceptionInfo.value || 'Eval error'));
        } else {
          resolve(result);
        }
      });
    });

  return {
    async ensureAgent() {
      const present = await evalExpr<boolean>('Boolean(window.__CUELINE_DEVTOOLS_AGENT__)');
      if (!present) {
        if (!cachedBundle) {
          const url = chrome.runtime.getURL('page-agent.global.js');
          const res = await fetch(url);
          cachedBundle = await res.text();
        }
        await evalExpr(cachedBundle);
      }
    },
    callAsync(method, args) {
      return evalExpr<string>(
        `window.__CUELINE_DEVTOOLS_AGENT__.callAsync(${JSON.stringify(method)}, ${JSON.stringify(args)})`,
      );
    },
    async callSync(method, args) {
      await evalExpr(`window.__CUELINE_DEVTOOLS_AGENT__?.callSync(${JSON.stringify(method)}, ${JSON.stringify(args)})`);
    },
    pollJob(jobId) {
      return evalExpr<PageAgentJob>(`window.__CUELINE_DEVTOOLS_AGENT__.pollJob(${JSON.stringify(jobId)})`);
    },
    drainState() {
      return evalExpr<AgentPollBundle>(
        'window.__CUELINE_DEVTOOLS_AGENT__ ? window.__CUELINE_DEVTOOLS_AGENT__.drainState() : { installed: false, events: [], pickState: { active: false, items: [], version: 0 } }',
      );
    },
    async inspectDollarZero() {
      await this.ensureAgent();
      return evalExpr('window.__CUELINE_DEVTOOLS_AGENT__.inspectNode($0)');
    },
    onDollarZeroChanged(listener) {
      chrome.devtools.panels.elements.onSelectionChanged.addListener(listener);
      return () => chrome.devtools.panels.elements.onSelectionChanged.removeListener(listener);
    },
    onTabChanged() {
      return () => undefined;
    },
  };
}

export function createChromeScriptingBridge(): AgentBridge {
  const getActiveTabId = async (): Promise<number> => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabId = tabs[0]?.id;
    if (typeof tabId !== 'number') throw new Error('No active browser tab');
    return tabId;
  };

  const runInMain = async <A extends unknown[], T>(func: (...args: A) => T, args: A): Promise<T> => {
    const tabId = await getActiveTabId();
    const res = await chrome.scripting.executeScript<T, A>({
      target: { tabId },
      world: 'MAIN',
      func,
      args,
    });
    return res[0]?.result as T;
  };

  return {
    async ensureAgent() {
      const present = await runInMain(() => Boolean(window.__CUELINE_DEVTOOLS_AGENT__), []);
      if (!present) {
        const tabId = await getActiveTabId();
        await chrome.scripting.executeScript({
          target: { tabId },
          world: 'MAIN',
          files: ['page-agent.global.js'],
        });
      }
    },
    callAsync(method, args) {
      return runInMain<[string, unknown[]], string>(
        (m, a) => window.__CUELINE_DEVTOOLS_AGENT__!.callAsync(m as keyof DevtoolsTransport, a),
        [String(method), args],
      );
    },
    async callSync(method, args) {
      await runInMain<[string, unknown[]], void>(
        (m, a) => {
          window.__CUELINE_DEVTOOLS_AGENT__?.callSync(m as 'cancelPick' | 'releaseStudio', a);
        },
        [method, args],
      );
    },
    pollJob(jobId) {
      return runInMain<[string], PageAgentJob>((id) => window.__CUELINE_DEVTOOLS_AGENT__!.pollJob(id), [jobId]);
    },
    drainState() {
      return runInMain(
        () =>
          window.__CUELINE_DEVTOOLS_AGENT__
            ? window.__CUELINE_DEVTOOLS_AGENT__.drainState()
            : { installed: false, events: [], pickState: { active: false, items: [], version: 0 } },
        [],
      );
    },
    async inspectDollarZero() {
      return { info: null, matchingTours: [] };
    },
    onDollarZeroChanged() {
      return () => undefined;
    },
    onTabChanged(listener) {
      const onAct = () => listener();
      const onUpd = (_tabId: number, info: { status?: string }) => {
        if (info.status === 'complete') listener();
      };
      chrome.tabs.onActivated.addListener(onAct);
      chrome.tabs.onUpdated.addListener(onUpd);
      return () => {
        chrome.tabs.onActivated.removeListener(onAct);
        chrome.tabs.onUpdated.removeListener(onUpd);
      };
    },
  };
}

export function createAutoBridge(): AgentBridge {
  if (typeof chrome !== 'undefined' && chrome.devtools?.inspectedWindow) {
    return createChromeDevtoolsBridge();
  }
  return createChromeScriptingBridge();
}

export function createExtensionTransport(bridge: AgentBridge = createAutoBridge()): DevtoolsTransport & {
  inspectDollarZero(): Promise<{ info: InspectedElementInfo | null; matchingTours: Array<{ tourId: string; stepId: string }> }>;
} {
  const updateListeners = new Set<(event?: CuelineEvent) => void>();
  const elementListeners = new Set<(info: InspectedElementInfo, source: 'picker' | 'devtools-elements') => void>();
  const multiPickListeners = new Set<(items: InspectedElementInfo[]) => void>();
  let lastPickVersion = 0;

  const callRemote = async <T>(method: keyof DevtoolsTransport, args: unknown[] = [], timeoutMs = 60000): Promise<T> => {
    await bridge.ensureAgent();
    const jobId = await bridge.callAsync(method, args);
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const status = await bridge.pollJob(jobId);
      if (status.status === 'done') return status.result as T;
      if (status.status === 'error') throw new Error(status.error || 'Remote job error');
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(`Timed out waiting for ${String(method)}`);
  };

  const inspectDollarZero = async () => bridge.inspectDollarZero();

  const unsubDollarZero = bridge.onDollarZeroChanged(() => {
    void inspectDollarZero()
      .then((res) => {
        if (res.info) {
          for (const fn of elementListeners) fn(res.info, 'devtools-elements');
        }
      })
      .catch(() => undefined);
  });

  const unsubTab = bridge.onTabChanged(() => {
    for (const fn of updateListeners) fn();
  });

  const pollTimer = setInterval(() => {
    void bridge
      .drainState()
      .then(async (initialBundle) => {
        let bundle = initialBundle;
        if (bundle.installed === false) {
          await bridge.ensureAgent();
          bundle = await bridge.drainState();
          for (const fn of updateListeners) fn();
        }
        for (const ev of bundle.events ?? []) {
          for (const fn of updateListeners) fn(ev);
        }
        if (bundle.pickState) {
          const prevVersion = lastPickVersion;
          lastPickVersion = bundle.pickState.version;
          if (bundle.pickState.active && bundle.pickState.version !== prevVersion) {
            for (const fn of multiPickListeners) fn(bundle.pickState.items);
          }
        }
      })
      .catch(() => undefined);
  }, 250);

  return {
    surface: 'extension',
    inspectDollarZero,

    getSnapshot() {
      return callRemote<DevtoolsSnapshot>('getSnapshot');
    },

    async pickElement() {
      const info = await callRemote<InspectedElementInfo | null>('pickElement', [], 300000);
      if (info) {
        for (const fn of elementListeners) fn(info, 'picker');
      }
      return info;
    },

    async pickElements(options: PickSessionOptions = {}) {
      const { onUpdate: _ignored, ...serializable } = options;
      const items = await callRemote<InspectedElementInfo[] | null>('pickElements', [serializable], 300000);
      if (items?.[0]) {
        for (const fn of elementListeners) fn(items[0], 'picker');
      }
      return items;
    },

    finishPick() {
      return callRemote<InspectedElementInfo[] | null>('finishPick', []);
    },

    cancelPick() {
      void bridge.callSync('cancelPick', []).catch(() => undefined);
    },

    inspectSelector(selector: string) {
      return callRemote<{ valid: boolean; count: number; info: InspectedElementInfo | null }>('inspectSelector', [selector]);
    },

    highlightSelector(selector: string | null) {
      return callRemote<void>('highlightSelector', [selector]);
    },

    previewTour(config: TourConfig, stepIndex = 0) {
      return callRemote<void>('previewTour', [config, stepIndex]);
    },

    startTour(tourId: string, onlyNew = false) {
      return callRemote<void>('startTour', [tourId, onlyNew]);
    },

    stopTour() {
      return callRemote<void>('stopTour', []);
    },

    stepControl(action: 'next' | 'prev' | 'skip' | number) {
      return callRemote<void>('stepControl', [action]);
    },

    registerOrUpdateTour(config: TourConfig | CuelineBundleConfig) {
      return callRemote<void>('registerOrUpdateTour', [config]);
    },

    setStudioActive(active: boolean) {
      return callRemote<void>('setStudioActive', [active]);
    },

    configureEngine(options: Partial<CuelineOptions>) {
      return callRemote<void>('configureEngine', [options]);
    },

    setContext(context: Partial<CuelineContext>) {
      return callRemote<void>('setContext', [context]);
    },

    resetProgress(tourId?: string) {
      return callRemote<void>('resetProgress', [tourId]);
    },

    saveConfigFile(payload: SaveConfigPayload) {
      return callRemote<{ ok: boolean; path?: string; error?: string }>('saveConfigFile', [payload]);
    },

    attachToConfigFile(payload: AttachStepPayload) {
      return callRemote<{ ok: boolean; path?: string; config?: CuelineFileConfig; error?: string }>('attachToConfigFile', [payload]);
    },

    uploadMedia(payload: UploadMediaPayload) {
      return callRemote<{ ok: boolean; src?: string; error?: string }>('uploadMedia', [payload]);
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
      clearInterval(pollTimer);
      void bridge.callSync('releaseStudio', []).catch(() => undefined);
      unsubDollarZero();
      unsubTab();
      updateListeners.clear();
      elementListeners.clear();
      multiPickListeners.clear();
    },
  };
}
