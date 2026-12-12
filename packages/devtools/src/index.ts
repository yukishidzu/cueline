import type { Cueline } from '@cueline/core';
import { renderDevtoolsPanel } from './panel';
import type { DevtoolsPanelController, DevtoolsTab } from './panel';
import { devtoolsStyles } from './styles';
import { createInPageTransport } from './transport';

export {
  analyzeElement,
  buildStructuralSelector,
  composeSelector,
  countSelectorMatches,
  ElementPickerOverlay,
  escapeAttrValue,
  escapeCssIdentifier,
  isDevtoolsOrCuelineNode,
  testSelector,
} from './inspector';
export type {
  BreadcrumbEntry,
  InspectedElementInfo,
  PickSessionOptions,
  SelectorCandidate,
  SelectorComposerState,
} from './inspector';
export {
  applyMarkdownSnippet,
  getStepTargetsList,
  renderDevtoolsPanel,
  setStepTargetsList,
} from './panel';
export type { DevtoolsPanelController, DevtoolsPanelOptions, DevtoolsTab } from './panel';
export { devtoolsStyles } from './styles';
export { createInPageTransport } from './transport';
export type {
  AttachStepPayload,
  ConfigFileEntry,
  DevtoolsSnapshot,
  DevtoolsTransport,
  SaveConfigPayload,
  UploadMediaPayload,
} from './transport';
export {
  parseCuelineYaml,
  parseImportedCuelineConfig,
  serializeCuelineJson,
  serializeCuelineYaml,
} from './yaml';
export type { ImportedCuelineResult } from './yaml';

export interface MountCuelineDevtoolsOptions {
  cueline?: Cueline;
  locale?: 'ru' | 'en';
  defaultOpen?: boolean;
  defaultTab?: DevtoolsTab;
  dock?: 'bottom' | 'right';
}

export interface CuelineDevtoolsHandle {
  open(tab?: DevtoolsTab): void;
  close(): void;
  toggle(): void;
  pick(): Promise<void>;
  destroy(): void;
}

const HOST_TAG = 'cueline-devtools-host';

export function mountCuelineDevtools(options: MountCuelineDevtoolsOptions = {}): CuelineDevtoolsHandle {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      open: () => undefined,
      close: () => undefined,
      toggle: () => undefined,
      pick: async () => undefined,
      destroy: () => undefined,
    };
  }

  const existing = document.querySelector(HOST_TAG) as (HTMLElement & { __handle?: CuelineDevtoolsHandle }) | null;
  if (existing?.__handle) return existing.__handle;

  const host = document.createElement(HOST_TAG) as HTMLElement & { __handle?: CuelineDevtoolsHandle };
  const shadow = host.attachShadow({ mode: 'open' });
  const transport = createInPageTransport(options.cueline);

  let isOpen = Boolean(options.defaultOpen);
  let dockMode: 'bottom' | 'right' = options.dock ?? 'bottom';
  let controller: DevtoolsPanelController | null = null;

  const pillStyle = document.createElement('style');
  pillStyle.textContent = devtoolsStyles;

  const pillWrap = document.createElement('div');
  pillWrap.className = 'cdt-pill-wrap cdt-theme-root';

  const mainBtn = document.createElement('button');
  mainBtn.type = 'button';
  mainBtn.className = 'cdt-pill-btn';
  mainBtn.title = 'Toggle Cueline DevTools (Alt+Shift+C)';

  const logo = document.createElement('span');
  logo.className = 'cdt-pill-logo';
  logo.textContent = 'C';

  const label = document.createElement('span');
  label.textContent = 'Cueline';

  const badge = document.createElement('span');
  badge.className = 'cdt-pill-badge';
  badge.textContent = 'Studio';

  mainBtn.append(logo, label, badge);

  const divider = document.createElement('span');
  divider.className = 'cdt-pill-divider';

  const quickPickBtn = document.createElement('button');
  quickPickBtn.type = 'button';
  quickPickBtn.className = 'cdt-pill-pick';
  quickPickBtn.title = 'Pick Element on Page (Alt+Shift+X)';
  quickPickBtn.textContent = 'Pick';

  pillWrap.append(mainBtn, divider, quickPickBtn);

  const dockEl = document.createElement('div');
  dockEl.className = 'cdt-dock';
  dockEl.dataset.dock = dockMode;
  dockEl.style.display = isOpen ? 'flex' : 'none';

  shadow.append(pillStyle, pillWrap, dockEl);
  document.body.append(host);

  const ensurePanel = () => {
    if (controller) return controller;
    controller = renderDevtoolsPanel(dockEl, transport, {
      locale: options.locale ?? (document.documentElement.lang === 'en' ? 'en' : 'ru'),
      initialTab: options.defaultTab ?? 'builder',
      dockMode,
      onDockChange: (nextDock) => {
        dockMode = nextDock;
        dockEl.dataset.dock = nextDock;
      },
      onClose: () => {
        isOpen = false;
        dockEl.style.display = 'none';
      },
      onBeforePick: () => {
        const wasOpen = isOpen;
        if (wasOpen) dockEl.style.display = 'none';
        quickPickBtn.dataset.active = 'true';
        return () => {
          delete quickPickBtn.dataset.active;
          isOpen = true;
          dockEl.style.display = 'flex';
        };
      },
    });
    return controller;
  };

  if (isOpen) ensurePanel();

  const syncPillBadge = async () => {
    const snap = await transport.getSnapshot();
    if (snap.state.isRunning) {
      badge.textContent = `${snap.state.activeTourId} · ${snap.state.activeStepNumber}/${snap.state.eligibleStepsCount}`;
    } else if (snap.tours.length) {
      badge.textContent = `${snap.tours.length} tours`;
    } else {
      badge.textContent = 'Studio';
    }
  };

  const unsub = transport.onUpdate(() => {
    void syncPillBadge();
  });
  void syncPillBadge();

  const open = (tab?: DevtoolsTab) => {
    const ctrl = ensurePanel();
    if (tab) ctrl.setTab(tab);
    isOpen = true;
    dockEl.style.display = 'flex';
    void ctrl.refresh();
  };

  const close = () => {
    isOpen = false;
    dockEl.style.display = 'none';
  };

  const toggle = () => {
    if (isOpen) close();
    else open();
  };

  const pick = async () => {
    const ctrl = ensurePanel();
    await ctrl.triggerPick();
  };

  mainBtn.addEventListener('click', toggle);
  quickPickBtn.addEventListener('click', () => void pick());

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey && event.shiftKey && event.code === 'KeyC') {
      event.preventDefault();
      toggle();
    } else if (event.altKey && event.shiftKey && event.code === 'KeyX') {
      event.preventDefault();
      void pick();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const handle: CuelineDevtoolsHandle = {
    open,
    close,
    toggle,
    pick,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      unsub();
      controller?.destroy();
      transport.destroy();
      host.remove();
    },
  };

  host.__handle = handle;
  return handle;
}
