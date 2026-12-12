import type { CuelineEvent } from '@cueline/core';
import type {
  CuelineBundleConfig,
  CuelineFileConfig,
  Placement,
  ProgressStyle,
  ResponsiveStepOverride,
  StepDefaults,
  StyleConfig,
  StylePreset,
  TourConfig,
  TourMedia,
  TourMode,
  TourStep,
  TourTarget,
  ViewportBucket,
} from '@cueline/schema';
import { isCuelineBundle } from '@cueline/schema';
import { composeSelector } from './inspector';
import type { InspectedElementInfo, SelectorComposerState } from './inspector';
import { devtoolsStyles } from './styles';
import type { DevtoolsSnapshot, DevtoolsTransport } from './transport';
import { parseImportedCuelineConfig, serializeCuelineJson, serializeCuelineYaml } from './yaml';

export type DevtoolsTab = 'builder' | 'context' | 'config';

export interface DevtoolsPanelOptions {
  locale?: 'ru' | 'en';
  initialTab?: DevtoolsTab;
  dockMode?: 'bottom' | 'right' | 'full';
  onDockChange?: (dock: 'bottom' | 'right') => void;
  onClose?: () => void;
  onBeforePick?: () => () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const deepClone = <T>(val: T): T => JSON.parse(JSON.stringify(val)) as T;

export function getStepTargetsList(step: TourStep): TourTarget[] {
  if (step.targets && step.targets.length) return step.targets.map((t) => ({ ...t }));
  if (step.target) return [{ selector: step.target, primary: true }];
  return [];
}

export function setStepTargetsList(step: TourStep, list: TourTarget[]): void {
  const cleaned = list.filter((item) => item.selector.trim().length > 0);
  if (cleaned.length === 0) {
    delete step.target;
    delete step.targets;
    return;
  }
  if (cleaned.length === 1) {
    const single = cleaned[0]!;
    if (single.padding === undefined && single.radius === undefined) {
      delete step.targets;
      step.target = single.selector;
      return;
    }
  }
  delete step.target;
  if (!cleaned.some((item) => item.primary)) {
    cleaned[0]!.primary = true;
  }
  step.targets = cleaned;
}

export function applyMarkdownSnippet(
  value: string,
  start: number,
  end: number,
  kind: 'bold' | 'italic' | 'code' | 'list' | 'kbd' | 'btn' | 'badge' | 'link',
): { text: string; caret: number } {
  const selected = value.slice(start, end);
  let inserted = '';
  if (kind === 'bold') inserted = `**${selected || 'текст'}**`;
  else if (kind === 'italic') inserted = `*${selected || 'текст'}*`;
  else if (kind === 'code') inserted = `\`${selected || 'код'}\``;
  else if (kind === 'list') inserted = `${start > 0 && value[start - 1] !== '\n' ? '\n' : ''}- ${selected || 'Пункт'}`;
  else if (kind === 'kbd') inserted = `{{kbd:${selected || 'Enter'}}}`;
  else if (kind === 'btn') inserted = `{{btn:${selected || 'Кнопка'}|primary}}`;
  else if (kind === 'badge') inserted = `{{badge:${selected || 'NEW'}}}`;
  else inserted = `{{link:${selected || 'Ссылка'}|#}}`;
  const next = value.slice(0, start) + inserted + value.slice(end);
  return { text: next, caret: start + inserted.length };
}

export interface DevtoolsPanelController {
  refresh(): Promise<void>;
  triggerPick(multi?: boolean): Promise<void>;
  setTab(tab: DevtoolsTab): void;
  destroy(): void;
}

export function renderDevtoolsPanel(
  container: HTMLElement | ShadowRoot,
  transport: DevtoolsTransport,
  panelOptions: DevtoolsPanelOptions = {},
): DevtoolsPanelController {
  let activeView: 'builder' | 'config' = panelOptions.initialTab === 'config' ? 'config' : 'builder';
  let snapshot: DevtoolsSnapshot | null = null;
  const drafts = new Map<string, TourConfig>();
  const existingTourIds = new Set<string>();
  const userDraftIds = new Set<string>();
  const tourSourceFile = new Map<string, { path: string; isBundle: boolean }>();
  let currentPageOrigin: string | undefined;
  let initialDraftCreated = false;
  let autoDraftId = '';
  let selectedTourId = '';
  let selectedStepIndex = 0;
  let isPicking = false;
  let pickSessionSeq = 0;
  let liveStepPreview = false;
  let isPreviewRunning = false;
  let expandedTargetIdx: number | null = null;
  let showMediaInput = false;
  let showAdvanced = false;
  let showResponsive = false;
  let activeViewport: ViewportBucket = 'mobile';
  let showImportBox = false;
  let configFormat: 'yaml' | 'json' = 'yaml';
  let configScope: 'tour' | 'bundle' = 'bundle';
  let selectedFilePath = 'src/cueline.config.yaml';

  const inspectedMap = new Map<number, InspectedElementInfo>();
  const composerMap = new Map<number, SelectorComposerState>();
  const matchInfoMap = new Map<number, { valid: boolean; count: number; loading: boolean }>();
  const globalStyleDraft: StyleConfig = {};
  const globalDefaultsDraft: StepDefaults = {};

  const styleEl = document.createElement('style');
  styleEl.textContent = devtoolsStyles;
  const shell = el('div', 'cdt-shell cdt-theme-root');
  const topbarSlot = el('div');
  topbarSlot.style.flex = 'none';
  const bodyEl = el('div', 'cdt-body');
  const footerSlot = el('div');
  footerSlot.style.flex = 'none';
  const importFileInput = document.createElement('input');
  importFileInput.type = 'file';
  importFileInput.accept = '.yaml,.yml,.json,application/json,text/yaml';
  importFileInput.style.display = 'none';

  const importConfigText = (rawText: string) => {
    const res = parseImportedCuelineConfig(rawText);
    if (!res.ok) {
      showToast(res.error ?? 'Не удалось загрузить конфиг');
      return false;
    }
    if (res.style) Object.assign(globalStyleDraft, res.style);
    if (res.defaults) Object.assign(globalDefaultsDraft, res.defaults);
    for (const importedTour of res.tours) {
      const cloned = deepClone(importedTour);
      drafts.set(cloned.id, cloned);
      existingTourIds.add(cloned.id);
      userDraftIds.delete(cloned.id);
      void transport.registerOrUpdateTour(cloned);
    }
    selectedTourId = res.tours[0]!.id;
    selectedStepIndex = 0;
    expandedTargetIdx = null;
    inspectedMap.clear();
    matchInfoMap.clear();
    showImportBox = false;
    activeView = 'builder';
    showToast(res.tours.length === 1 ? `Загружен тур «${res.tours[0]!.id}»` : `Загружено туров: ${res.tours.length}`);
    render({ resetScroll: true });
    return true;
  };

  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files?.[0];
    importFileInput.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importConfigText(reader.result);
      }
    };
    reader.readAsText(file);
  });

  shell.append(topbarSlot, bodyEl, footerSlot, importFileInput);
  container.append(styleEl, shell);

  let toastTimer = 0;
  let liveSyncTimer = 0;
  const showToast = (message: string) => {
    let existing = shell.querySelector('.cdt-toast');
    if (!existing) {
      existing = el('div', 'cdt-toast');
      shell.append(existing);
    }
    existing.textContent = message;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => existing?.remove(), 2400);
  };

  const nextStepId = (tour: TourConfig): string => {
    let n = tour.steps.length + 1;
    while (tour.steps.some((s) => s.id === `step-${n}`)) n++;
    return `step-${n}`;
  };

  const resetForNewOrigin = () => {
    drafts.clear();
    existingTourIds.clear();
    userDraftIds.clear();
    tourSourceFile.clear();
    inspectedMap.clear();
    composerMap.clear();
    matchInfoMap.clear();
    initialDraftCreated = false;
    autoDraftId = '';
    selectedTourId = '';
    selectedStepIndex = 0;
    expandedTargetIdx = null;
    liveStepPreview = false;
    isPreviewRunning = false;
    selectedFilePath = 'src/cueline.config.yaml';
  };

  const syncDrafts = (snap: DevtoolsSnapshot) => {
    if (snap.pageOrigin && currentPageOrigin && snap.pageOrigin !== currentPageOrigin) {
      resetForNewOrigin();
    }
    if (snap.pageOrigin) currentPageOrigin = snap.pageOrigin;

    for (const file of snap.files) {
      if (isCuelineBundle(file.config)) {
        for (const tour of file.config.tours) {
          tourSourceFile.set(tour.id, { path: file.path, isBundle: true });
          if (!userDraftIds.has(tour.id)) existingTourIds.add(tour.id);
          if (!drafts.has(tour.id)) drafts.set(tour.id, deepClone(tour));
        }
      } else {
        tourSourceFile.set(file.config.id, { path: file.path, isBundle: false });
        if (!userDraftIds.has(file.config.id)) existingTourIds.add(file.config.id);
        if (!drafts.has(file.config.id)) drafts.set(file.config.id, deepClone(file.config));
      }
    }
    for (const tour of snap.tours) {
      if (!userDraftIds.has(tour.id)) existingTourIds.add(tour.id);
      if (!drafts.has(tour.id)) drafts.set(tour.id, deepClone(tour));
    }
    if (!initialDraftCreated) {
      initialDraftCreated = true;
      let candidate = 'new-tour';
      let suffix = 2;
      while (drafts.has(candidate)) candidate = `new-tour-${suffix++}`;
      autoDraftId = candidate;
      userDraftIds.add(candidate);
      drafts.set(candidate, {
        id: candidate,
        version: 1,
        mode: 'tour',
        steps: [{ id: 'step-1', title: '', body: '' }],
      });
      if (!selectedTourId) selectedTourId = candidate;
    }
    if (!drafts.size) {
      drafts.set('guide', {
        id: 'guide',
        version: 1,
        mode: 'tour',
        steps: [{ id: 'step-1', title: '', body: '' }],
      });
    }
    const allIds = [...drafts.keys()];
    if (!selectedTourId || !drafts.has(selectedTourId)) {
      selectedTourId = allIds[0] ?? 'guide';
    }
    if (snap.files.length) {
      const bundle = snap.files.find((f) => f.isBundle);
      if (bundle && selectedFilePath === 'src/cueline.config.yaml') {
        selectedFilePath = bundle.path;
      }
    }
    if (!Object.keys(globalStyleDraft).length && snap.options.style) {
      Object.assign(globalStyleDraft, snap.options.style);
    }
    if (!Object.keys(globalDefaultsDraft).length && snap.options.defaults) {
      Object.assign(globalDefaultsDraft, snap.options.defaults);
    }
  };

  const getCurrentTour = (): TourConfig => {
    let tour = drafts.get(selectedTourId);
    if (!tour) {
      tour = { id: selectedTourId || 'guide', version: 1, mode: 'tour', steps: [{ id: 'step-1', title: '', body: '' }] };
      drafts.set(tour.id, tour);
      selectedTourId = tour.id;
    }
    if (!tour.steps.length) {
      tour.steps.push({ id: 'step-1', title: '', body: '' });
    }
    selectedStepIndex = Math.max(0, Math.min(selectedStepIndex, tour.steps.length - 1));
    return tour;
  };

  const getCurrentStep = (): TourStep => getCurrentTour().steps[selectedStepIndex]!;

  const syncLive = (debounced = false) => {
    const runSync = () => {
      const tour = getCurrentTour();
      void transport.registerOrUpdateTour(tour);
      if ((liveStepPreview || isPreviewRunning) && !isPicking) {
        void transport.previewTour(tour, selectedStepIndex);
      }
    };
    window.clearTimeout(liveSyncTimer);
    if (debounced) {
      liveSyncTimer = window.setTimeout(runSync, 80);
    } else {
      runSync();
    }
  };

  const applyPickedItems = (items: InspectedElementInfo[], showPreviewIfEnabled = false) => {
    const step = getCurrentStep();
    const list: TourTarget[] = items.map((item, idx) => ({
      selector: item.smartSelector,
      ...(idx === 0 ? { primary: true } : {}),
    }));
    setStepTargetsList(step, list);
    inspectedMap.clear();
    composerMap.clear();
    matchInfoMap.clear();
    items.forEach((info, idx) => {
      inspectedMap.set(idx, info);
      matchInfoMap.set(idx, { valid: true, count: 1, loading: false });
      const uniqueData = info.dataAttributes.find((d) => d.matchCount === 1);
      composerMap.set(idx, {
        tagName: info.tagName,
        useTag: false,
        id: info.id,
        useId: Boolean(info.id && info.idMatchCount === 1 && !uniqueData),
        selectedData: uniqueData ? [uniqueData.selector] : [],
        selectedClasses: !uniqueData && !info.id && info.classes[0] ? [info.classes[0].name] : [],
        selectedAria: [],
        parentPrefix: '',
      });
    });
    expandedTargetIdx = null;
    const tour = getCurrentTour();
    void transport.registerOrUpdateTour(tour);
    if (showPreviewIfEnabled && (liveStepPreview || isPreviewRunning) && !isPicking) {
      void transport.previewTour(tour, selectedStepIndex);
    }
    render();
  };

  const finishActivePick = async (preserveFocus = false) => {
    if (!isPicking) return;
    pickSessionSeq++;
    isPicking = false;
    if (preserveFocus) {
      const btn = shell.querySelector<HTMLButtonElement>('[data-pick-btn="true"]');
      if (btn) {
        btn.textContent = 'Выбрать элементы';
        btn.className = 'cdt-btn cdt-btn-sm cdt-btn-primary';
      }
      await transport.finishPick();
      syncLive();
      return;
    }
    const items = await transport.finishPick();
    if (items) {
      applyPickedItems(items, true);
    } else {
      syncLive();
      render();
    }
  };

  const triggerPick = async () => {
    if (isPicking) {
      await finishActivePick(false);
      return;
    }
    const seq = ++pickSessionSeq;
    const step = getCurrentStep();
    const initialSelectors = getStepTargetsList(step).map((t) => t.selector);
    isPicking = true;
    await transport.highlightSelector(null);
    await transport.stopTour();
    render();
    const restore = panelOptions.onBeforePick?.();
    const items = await transport.pickElements({ initialSelectors, multi: true });
    restore?.();
    if (seq !== pickSessionSeq) return;
    isPicking = false;
    if (items) {
      applyPickedItems(items, true);
    } else {
      syncLive();
      render();
    }
  };

  const isUntouchedAutoDraft = (t: TourConfig): boolean =>
    t.id === autoDraftId &&
    t.steps.length === 1 &&
    !t.steps[0]?.target &&
    !(t.steps[0]?.targets?.length) &&
    !t.steps[0]?.title.trim() &&
    !t.steps[0]?.body.trim();

  const buildBundle = (): CuelineBundleConfig => {
    const tours = [...drafts.values()].filter((t) => {
      const source = tourSourceFile.get(t.id);
      if (source && !source.isBundle && t.id !== selectedTourId) return false;
      if (t.id !== selectedTourId && isUntouchedAutoDraft(t)) return false;
      return true;
    });
    return {
      version: 1,
      ...(snapshot?.options.locale ? { locale: snapshot.options.locale } : {}),
      ...(Object.keys(globalStyleDraft).length ? { style: globalStyleDraft } : {}),
      ...(Object.keys(globalDefaultsDraft).length ? { defaults: globalDefaultsDraft } : {}),
      tours: tours.length ? tours : [getCurrentTour()],
    };
  };

  const saveConfig = async () => {
    const tour = getCurrentTour();
    await transport.registerOrUpdateTour(tour);

    const source = tourSourceFile.get(tour.id);
    if (!snapshot?.viteConnected) {
      const payload: CuelineFileConfig =
        source && !source.isBundle ? tour : buildBundle();
      const yaml = serializeCuelineYaml(payload);
      const blob = new Blob([yaml], { type: 'text/yaml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = source && !source.isBundle ? `${tour.id}.cueline.yaml` : 'cueline.config.yaml';
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Конфиг скачан (${a.download})`);
      return;
    }

    const matching =
      (source ? snapshot.files.find((f) => f.path === source.path) : undefined) ??
      snapshot.files.find((f) => f.isBundle) ??
      snapshot.files.find((f) => f.path === selectedFilePath);

    const targetPath = matching?.path ?? selectedFilePath;
    const isJson = targetPath.endsWith('.json');
    const payload: CuelineFileConfig =
      matching && !matching.isBundle && !targetPath.includes('cueline.config')
        ? tour
        : buildBundle();

    const res = await transport.saveConfigFile({
      path: targetPath,
      format: isJson ? 'json' : 'yaml',
      config: payload,
    });
    if (res.ok) {
      if (autoDraftId === tour.id) autoDraftId = '';
      showToast(`Сохранено в ${res.path ?? targetPath}`);
      await refresh();
    } else {
      showToast(res.error ?? 'Ошибка сохранения');
    }
  };

  const refresh = async () => {
    snapshot = await transport.getSnapshot();
    syncDrafts(snapshot);
    render();
  };

  const renderSegmented = <T extends string>(
    options: Array<{ value: T; label: string }>,
    current: T,
    onSelect: (val: T) => void,
  ): HTMLElement => {
    const seg = el('div', 'cdt-seg');
    for (const opt of options) {
      const btn = el('button', 'cdt-seg-btn', opt.label);
      btn.type = 'button';
      btn.dataset.active = String(current === opt.value);
      btn.addEventListener('click', () => onSelect(opt.value));
      seg.append(btn);
    }
    return seg;
  };

  const renderTopbar = (): HTMLElement => {
    const tour = getCurrentTour();
    const bar = el('header', 'cdt-topbar');

    const sel = el('select', 'cdt-select');
    sel.style.flex = '1';
    const draftTours = [...drafts.values()].filter((t) => !existingTourIds.has(t.id));
    const projectTours = [...drafts.values()].filter((t) => existingTourIds.has(t.id));

    if (draftTours.length) {
      const grpDraft = document.createElement('optgroup');
      grpDraft.label = 'Черновики';
      for (const item of draftTours) {
        const o = el('option', undefined, item.id);
        o.value = item.id;
        grpDraft.append(o);
      }
      sel.append(grpDraft);
    }

    if (projectTours.length) {
      const grpProj = document.createElement('optgroup');
      grpProj.label = 'Туры проекта';
      for (const item of projectTours) {
        const o = el('option', undefined, item.id);
        o.value = item.id;
        grpProj.append(o);
      }
      sel.append(grpProj);
    }

    const newOpt = el('option', undefined, '+ Создать новый тур');
    newOpt.value = '__new__';
    const importOpt = el('option', undefined, '+ Загрузить конфиг (YAML / JSON)…');
    importOpt.value = '__import__';
    sel.append(newOpt, importOpt);
    sel.value = tour.id;
    sel.addEventListener('change', () => {
      if (isPreviewRunning) {
        isPreviewRunning = false;
        void transport.stopTour();
      }
      if (sel.value === '__import__') {
        sel.value = tour.id;
        importFileInput.click();
        return;
      }
      if (sel.value === '__new__') {
        let n = drafts.size + 1;
        let id = `tour-${n}`;
        while (drafts.has(id)) id = `tour-${++n}`;
        userDraftIds.add(id);
        drafts.set(id, {
          id,
          version: 1,
          mode: 'tour',
          steps: [{ id: 'step-1', title: '', body: '' }],
        });
        selectedTourId = id;
        selectedStepIndex = 0;
        expandedTargetIdx = null;
        inspectedMap.clear();
        syncLive();
        render();
        return;
      }
      selectedTourId = sel.value;
      selectedStepIndex = 0;
      expandedTargetIdx = null;
      inspectedMap.clear();
      matchInfoMap.clear();
      syncLive();
      render();
    });

    const toggleCodeBtn = el(
      'button',
      'cdt-btn cdt-btn-sm',
      activeView === 'config' ? '← Шаги' : 'Код YAML',
    );
    toggleCodeBtn.type = 'button';
    toggleCodeBtn.addEventListener('click', () => {
      activeView = activeView === 'config' ? 'builder' : 'config';
      render();
    });

    bar.append(sel, toggleCodeBtn);
    if (panelOptions.onClose) {
      const closeBtn = el('button', 'cdt-btn cdt-btn-sm', 'X');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', () => panelOptions.onClose?.());
      bar.append(closeBtn);
    }
    return bar;
  };

  const renderSelectorDrawer = (
    step: TourStep,
    targets: TourTarget[],
    idx: number,
    targetItem: TourTarget,
  ): HTMLElement => {
    const drawer = el('div', 'cdt-drawer');
    const info = inspectedMap.get(idx);
    const matchInfo = matchInfoMap.get(idx);

    const applySel = (sel: string) => {
      targets[idx]!.selector = sel;
      setStepTargetsList(step, targets);
      matchInfoMap.delete(idx);
      void transport.inspectSelector(sel).then((res) => {
        matchInfoMap.set(idx, { valid: res.valid, count: res.count, loading: false });
        if (res.info) inspectedMap.set(idx, res.info);
        else inspectedMap.delete(idx);
        render();
      });
      syncLive();
      render();
    };

    if (!matchInfo) {
      matchInfoMap.set(idx, { valid: true, count: 0, loading: true });
      void transport.inspectSelector(targetItem.selector).then((res) => {
        matchInfoMap.set(idx, { valid: res.valid, count: res.count, loading: false });
        if (res.info) {
          inspectedMap.set(idx, res.info);
          composerMap.set(idx, {
            tagName: res.info.tagName,
            useTag: false,
            id: res.info.id,
            useId: Boolean(res.info.id && res.info.idMatchCount === 1),
            selectedData: res.info.dataAttributes[0] ? [res.info.dataAttributes[0].selector] : [],
            selectedClasses: [],
            selectedAria: [],
            parentPrefix: '',
          });
        }
        render();
      });
    }

    const statusHead = el('div', 'cdt-section-head');
    statusHead.append(el('span', 'cdt-muted', 'CSS-селектор'));
    const statusState = matchInfoMap.get(idx);
    if (statusState && !statusState.loading) {
      const badgeCls = !statusState.valid || statusState.count === 0
        ? 'cdt-badge cdt-badge-danger'
        : statusState.count === 1
          ? 'cdt-badge cdt-badge-ok'
          : 'cdt-badge';
      const badgeText = !statusState.valid
        ? 'Ошибка синтаксиса'
        : statusState.count === 0
          ? 'Не найден на странице'
          : statusState.count === 1
            ? '1 элемент'
            : `${statusState.count} элементов`;
      statusHead.append(el('span', badgeCls, badgeText));
    }
    drawer.append(statusHead);

    if (info) {
      const comp = composerMap.get(idx) ?? {
        tagName: info.tagName,
        useTag: false,
        id: info.id,
        useId: false,
        selectedClasses: [],
        selectedData: [],
        selectedAria: [],
        parentPrefix: '',
      };
      composerMap.set(idx, comp);

      if (info.breadcrumbs.length > 1) {
        const crumbs = el('div', 'cdt-breadcrumbs');
        info.breadcrumbs.forEach((crumb, cIdx) => {
          if (cIdx > 0) crumbs.append(el('span', 'cdt-muted', '/'));
          const cb = el('button', 'cdt-crumb', crumb.label);
          cb.type = 'button';
          cb.dataset.current = String(crumb.isCurrent);
          cb.addEventListener('click', async () => {
            const res = await transport.inspectSelector(crumb.selector);
            if (res.info) {
              inspectedMap.set(idx, res.info);
              applySel(res.info.smartSelector);
            }
          });
          crumbs.append(cb);
        });
        drawer.append(crumbs);
      }

      const chips = el('div', 'cdt-chips');
      if (info.idSelector) {
        const c = el('button', 'cdt-chip', info.idSelector);
        c.type = 'button';
        c.dataset.selected = String(comp.useId);
        c.addEventListener('click', () => {
          comp.useId = !comp.useId;
          applySel(composeSelector(comp));
        });
        chips.append(c);
      }
      for (const d of info.dataAttributes) {
        const sel = comp.selectedData.includes(d.selector);
        const c = el('button', 'cdt-chip', d.selector);
        c.type = 'button';
        c.dataset.selected = String(sel);
        c.addEventListener('click', () => {
          comp.selectedData = sel ? comp.selectedData.filter((x) => x !== d.selector) : [...comp.selectedData, d.selector];
          applySel(composeSelector(comp));
        });
        chips.append(c);
      }
      for (const cls of info.classes) {
        const sel = comp.selectedClasses.includes(cls.name);
        const c = el('button', 'cdt-chip', `.${cls.name}`);
        c.type = 'button';
        c.dataset.selected = String(sel);
        c.addEventListener('click', () => {
          comp.selectedClasses = sel ? comp.selectedClasses.filter((x) => x !== cls.name) : [...comp.selectedClasses, cls.name];
          applySel(composeSelector(comp));
        });
        chips.append(c);
      }
      if (chips.children.length) drawer.append(chips);
    }

    const manualIn = el('input', 'cdt-input cdt-mono');
    manualIn.value = targetItem.selector;
    manualIn.addEventListener('change', () => {
      if (manualIn.value.trim()) applySel(manualIn.value.trim());
    });
    drawer.append(manualIn);

    return drawer;
  };

  const renderBuilder = (): HTMLElement => {
    const tour = getCurrentTour();
    const step = getCurrentStep();
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '12px';

    // Step Bar
    const stepBar = el('div', 'cdt-step-bar');
    const strip = el('div', 'cdt-step-strip');
    tour.steps.forEach((_, idx) => {
      const pill = el('button', 'cdt-step-pill', `Шаг ${idx + 1}`);
      pill.type = 'button';
      pill.dataset.active = String(idx === selectedStepIndex);
      pill.addEventListener('click', () => {
        selectedStepIndex = idx;
        expandedTargetIdx = null;
        inspectedMap.clear();
        matchInfoMap.clear();
        syncLive();
        render();
      });
      strip.append(pill);
    });
    const plusBtn = el('button', 'cdt-step-pill', '+');
    plusBtn.type = 'button';
    plusBtn.title = 'Добавить шаг';
    plusBtn.addEventListener('click', () => {
      tour.steps.push({ id: nextStepId(tour), title: '', body: '' });
      selectedStepIndex = tour.steps.length - 1;
      expandedTargetIdx = null;
      inspectedMap.clear();
      matchInfoMap.clear();
      syncLive();
      render();
    });
    strip.append(plusBtn);
    stepBar.append(strip);

    const stepActions = el('div', 'cdt-row');
    stepActions.style.flex = 'none';
    stepActions.style.gap = '4px';

    const stepPreviewBtn = el(
      'button',
      liveStepPreview ? 'cdt-btn cdt-btn-sm cdt-btn-accent' : 'cdt-btn cdt-btn-sm',
      liveStepPreview ? 'Скрыть шаг' : 'Показать шаг',
    );
    stepPreviewBtn.type = 'button';
    stepPreviewBtn.addEventListener('click', async () => {
      if (isPicking) await finishActivePick(false);
      if (liveStepPreview) {
        liveStepPreview = false;
        await transport.stopTour();
      } else {
        isPreviewRunning = false;
        liveStepPreview = true;
        await transport.registerOrUpdateTour(tour);
        await transport.previewTour(tour, selectedStepIndex);
        const check = await transport.getSnapshot();
        if (!check.state.isRunning) {
          liveStepPreview = false;
          showToast('Элемент не найден на текущей странице');
        }
      }
      render();
    });
    stepActions.append(stepPreviewBtn);

    if (tour.steps.length > 1) {
      const delBtn = el('button', 'cdt-btn-quiet cdt-danger', '×');
      delBtn.type = 'button';
      delBtn.title = 'Удалить шаг';
      delBtn.addEventListener('click', () => {
        tour.steps.splice(selectedStepIndex, 1);
        selectedStepIndex = Math.max(0, Math.min(selectedStepIndex, tour.steps.length - 1));
        expandedTargetIdx = null;
        inspectedMap.clear();
        matchInfoMap.clear();
        syncLive();
        render();
      });
      stepActions.append(delBtn);
    }
    stepBar.append(stepActions);
    wrap.append(stepBar);

    // Block 1: Targets
    const secTargets = el('section', 'cdt-section');
    const th = el('div', 'cdt-section-head');
    th.append(el('h3', 'cdt-section-title', 'Выделение на экране'));
    const pickBtn = el(
      'button',
      isPicking ? 'cdt-btn cdt-btn-sm cdt-btn-accent' : 'cdt-btn cdt-btn-sm cdt-btn-primary',
      isPicking ? 'Готово' : 'Выбрать элементы',
    );
    pickBtn.type = 'button';
    pickBtn.dataset.pickBtn = 'true';
    pickBtn.addEventListener('click', () => void triggerPick());
    th.append(pickBtn);
    secTargets.append(th);

    const targets = getStepTargetsList(step);
    if (!targets.length) {
      secTargets.append(
        el('div', 'cdt-muted', 'Элемент не выбран — окно появится по центру. Нажмите «Выбрать элементы» и кликните по блокам.'),
      );
    } else {
      const pills = el('div', 'cdt-target-pills');
      targets.forEach((targetItem, idx) => {
        const pill = el('div', 'cdt-target-pill');
        pill.dataset.expanded = String(expandedTargetIdx === idx);
        pill.addEventListener('mouseenter', () => {
          if (!isPicking) void transport.highlightSelector(targetItem.selector);
        });
        pill.addEventListener('mouseleave', () => {
          if (!isPicking) void transport.highlightSelector(null);
        });

        const labelBtn = el('button', 'cdt-target-pill-btn', targetItem.selector);
        labelBtn.type = 'button';
        labelBtn.title = 'Нажмите, чтобы уточнить #id или классы';
        labelBtn.addEventListener('click', () => {
          expandedTargetIdx = expandedTargetIdx === idx ? null : idx;
          render();
        });

        const rmBtn = el('button', 'cdt-target-pill-remove', '×');
        rmBtn.type = 'button';
        rmBtn.title = 'Убрать элемент';
        rmBtn.addEventListener('click', () => {
          void transport.highlightSelector(null);
          targets.splice(idx, 1);
          setStepTargetsList(step, targets);
          expandedTargetIdx = null;
          inspectedMap.clear();
          matchInfoMap.clear();
          syncLive();
          render();
        });

        pill.append(labelBtn, rmBtn);
        pills.append(pill);
      });
      secTargets.append(pills);

      if (expandedTargetIdx !== null && targets[expandedTargetIdx]) {
        secTargets.append(renderSelectorDrawer(step, targets, expandedTargetIdx, targets[expandedTargetIdx]!));
      }
    }
    wrap.append(secTargets);

    // Block 2: Text & Media
    const secContent = el('section', 'cdt-section');
    const ch = el('div', 'cdt-section-head');
    ch.append(el('h3', 'cdt-section-title', 'Текст подсказки'));

    const toolbar = el('div', 'cdt-toolbar');
    const bodyArea = el('textarea', 'cdt-textarea');
    bodyArea.placeholder = 'Текст подсказки...';
    bodyArea.value = step.body;
    bodyArea.addEventListener('input', () => {
      step.body = bodyArea.value;
      syncLive(true);
    });

    const mdTools: Array<[string, 'bold' | 'italic' | 'code' | 'kbd']> = [
      ['Жирный', 'bold'],
      ['Курсив', 'italic'],
      ['Код', 'code'],
      ['Клавиша', 'kbd'],
    ];
    for (const [label, kind] of mdTools) {
      const tb = el('button', 'cdt-tool-btn', label);
      tb.type = 'button';
      tb.addEventListener('click', () => {
        const start = bodyArea.selectionStart ?? bodyArea.value.length;
        const end = bodyArea.selectionEnd ?? bodyArea.value.length;
        const next = applyMarkdownSnippet(bodyArea.value, start, end, kind);
        bodyArea.value = next.text;
        step.body = next.text;
        bodyArea.focus();
        bodyArea.setSelectionRange(next.caret, next.caret);
        syncLive(true);
      });
      toolbar.append(tb);
    }
    ch.append(toolbar);
    secContent.append(ch);

    const titleIn = el('input', 'cdt-input');
    titleIn.placeholder = 'Заголовок (необязательно)';
    titleIn.value = step.title;
    titleIn.addEventListener('input', () => {
      step.title = titleIn.value;
      syncLive(true);
    });
    secContent.append(titleIn, bodyArea);

    if (!step.media && !showMediaInput) {
      const addMediaRow = el('div', 'cdt-row');
      const addMediaBtn = el('button', 'cdt-btn-quiet', '+ Картинка или GIF');
      addMediaBtn.type = 'button';
      addMediaBtn.addEventListener('click', () => {
        showMediaInput = true;
        render();
      });
      addMediaRow.append(addMediaBtn);
      secContent.append(addMediaRow);
    } else if (!step.media && showMediaInput) {
      const srcRow = el('div', 'cdt-row');
      const fileIn = document.createElement('input');
      fileIn.type = 'file';
      fileIn.accept = 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm';
      fileIn.style.display = 'none';
      fileIn.addEventListener('change', () => {
        const file = fileIn.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          const up = await transport.uploadMedia({ filename: file.name, dataUrl });
          if (up.ok && up.src) {
            const type: TourMedia['type'] = file.type.startsWith('video/')
              ? 'video'
              : file.type === 'image/gif' || /\.gif$/i.test(file.name)
                ? 'gif'
                : 'image';
            step.media = {
              type,
              src: up.src,
              position: 'bottom',
              fit: 'cover',
              ...(type === 'gif' ? { controls: true } : {}),
            };
            showMediaInput = false;
            syncLive();
            render();
          } else {
            showToast(up.error ?? 'Ошибка загрузки');
          }
        };
        reader.readAsDataURL(file);
      });

      const pickFileBtn = el('button', 'cdt-btn cdt-btn-sm', 'Выбрать файл');
      pickFileBtn.type = 'button';
      pickFileBtn.addEventListener('click', () => fileIn.click());

      const urlIn = el('input', 'cdt-input cdt-mono');
      urlIn.style.flex = '1';
      urlIn.placeholder = 'или ссылка (https://... / .gif)';
      urlIn.addEventListener('change', () => {
        const v = urlIn.value.trim();
        if (!v) return;
        const type: TourMedia['type'] = /\.mp4|\.webm/i.test(v) ? 'video' : /\.gif/i.test(v) ? 'gif' : 'image';
        step.media = { type, src: v, position: 'bottom', fit: 'cover' };
        showMediaInput = false;
        syncLive();
        render();
      });

      const cancelM = el('button', 'cdt-btn-quiet', 'Отмена');
      cancelM.type = 'button';
      cancelM.addEventListener('click', () => {
        showMediaInput = false;
        render();
      });

      srcRow.append(pickFileBtn, urlIn, cancelM, fileIn);
      secContent.append(srcRow);
    } else if (step.media) {
      const m = step.media;
      if (m.type !== 'video') {
        const img = document.createElement('img');
        img.className = 'cdt-media-thumb';
        img.src = m.src.startsWith('/') && snapshot?.pageOrigin
          ? `${snapshot.pageOrigin}${m.src}`
          : m.src;
        img.alt = m.alt ?? '';
        secContent.append(img);
      }
      const posRow = el('div', 'cdt-prop-row');
      posRow.append(
        el('span', 'cdt-prop-label', 'Медиа'),
        renderSegmented<'top' | 'bottom'>(
          [
            { value: 'top', label: 'Сверху' },
            { value: 'bottom', label: 'Снизу' },
          ],
          m.position ?? 'bottom',
          (val) => {
            m.position = val;
            syncLive();
            render();
          },
        ),
      );
      const optRow = el('div', 'cdt-row');
      optRow.style.justifyContent = 'space-between';

      const checks = el('div', 'cdt-row');
      const ctrlLbl = el('label', 'cdt-check');
      const ctrlChk = document.createElement('input');
      ctrlChk.type = 'checkbox';
      ctrlChk.checked = Boolean(m.controls);
      ctrlChk.addEventListener('change', () => {
        m.controls = ctrlChk.checked;
        syncLive();
      });
      ctrlLbl.append(ctrlChk, el('span', undefined, 'Кнопки паузы'));

      const zoomLbl = el('label', 'cdt-check');
      const zoomChk = document.createElement('input');
      zoomChk.type = 'checkbox';
      zoomChk.checked = Boolean(m.expandable);
      zoomChk.addEventListener('change', () => {
        m.expandable = zoomChk.checked;
        syncLive();
      });
      zoomLbl.append(zoomChk, el('span', undefined, 'Увеличение'));
      checks.append(ctrlLbl, zoomLbl);

      const rmMedia = el('button', 'cdt-btn-quiet cdt-danger', 'Удалить');
      rmMedia.type = 'button';
      rmMedia.addEventListener('click', () => {
        delete step.media;
        showMediaInput = false;
        syncLive();
        render();
      });

      optRow.append(checks, rmMedia);
      secContent.append(posRow, optRow);
    }
    wrap.append(secContent);

    // Block 3: Behavior (4 clean horizontal rows)
    const secBeh = el('section', 'cdt-section');
    secBeh.append(el('h3', 'cdt-section-title', 'Поведение'));

    // 1. Placement
    const rPlace = el('div', 'cdt-prop-row');
    rPlace.append(
      el('span', 'cdt-prop-label', 'Окно'),
      renderSegmented<Placement>(
        [
          { value: 'auto', label: 'Авто' },
          { value: 'top', label: 'Сверху' },
          { value: 'bottom', label: 'Снизу' },
          { value: 'left', label: 'Слева' },
          { value: 'right', label: 'Справа' },
        ],
        step.placement ?? 'auto',
        (val) => {
          step.placement = val;
          syncLive();
          render();
        },
      ),
    );

    // 2. Clicks
    const curClicks: 'blocked' | 'target' | 'free' =
      step.allowInteraction === true
        ? step.backdrop === false
          ? 'free'
          : 'target'
        : 'blocked';
    const rClicks = el('div', 'cdt-prop-row');
    rClicks.append(
      el('span', 'cdt-prop-label', 'Клики'),
      renderSegmented<'blocked' | 'target' | 'free'>(
        [
          { value: 'blocked', label: 'Заблокированы' },
          { value: 'target', label: 'Только блок' },
          { value: 'free', label: 'Свободно' },
        ],
        curClicks,
        (val) => {
          if (val === 'blocked') {
            step.allowInteraction = false;
            delete step.backdrop;
            delete step.advanceOn;
          } else if (val === 'target') {
            step.allowInteraction = true;
            step.backdrop = true;
          } else {
            step.allowInteraction = true;
            step.backdrop = false;
          }
          syncLive();
          render();
        },
      ),
    );

    // 3. Scroll
    const isLocked = step.lockScroll ?? tour.defaults?.lockScroll ?? globalDefaultsDraft.lockScroll ?? false;
    const rScroll = el('div', 'cdt-prop-row');
    rScroll.append(
      el('span', 'cdt-prop-label', 'Скролл'),
      renderSegmented<'locked' | 'free'>(
        [
          { value: 'locked', label: 'Отключён' },
          { value: 'free', label: 'Разрешён' },
        ],
        isLocked ? 'locked' : 'free',
        (val) => {
          step.lockScroll = val === 'locked';
          syncLive();
          render();
        },
      ),
    );

    // 4. Advance
    const curAdv: 'manual' | 'click' = step.advanceOn?.event === 'click' ? 'click' : 'manual';
    const rAdv = el('div', 'cdt-prop-row');
    rAdv.append(
      el('span', 'cdt-prop-label', 'Переход'),
      renderSegmented<'manual' | 'click'>(
        [
          { value: 'manual', label: 'Кнопка Далее' },
          { value: 'click', label: 'Клик по блоку' },
        ],
        curAdv,
        (val) => {
          if (val === 'manual') {
            delete step.advanceOn;
          } else {
            step.advanceOn = { event: 'click' };
            step.allowInteraction = true;
          }
          syncLive();
          render();
        },
      ),
    );

    secBeh.append(rPlace, rClicks, rScroll, rAdv);
    wrap.append(secBeh);

    // Collapsed Disclosure: Advanced Tour Appearance & Settings
    const discBtn = el(
      'button',
      'cdt-disclosure',
      showAdvanced ? 'Оформление и настройки тура  ▾' : 'Оформление и настройки тура  ▸',
    );
    discBtn.type = 'button';
    discBtn.addEventListener('click', () => {
      showAdvanced = !showAdvanced;
      render();
    });
    wrap.append(discBtn);

    if (showAdvanced) {
      const adv = el('section', 'cdt-section');
      tour.style = tour.style ?? {};
      tour.defaults = tour.defaults ?? {};

      const rTourId = el('div', 'cdt-prop-row');
      const idIn = el('input', 'cdt-input cdt-mono');
      idIn.style.flex = '1';
      idIn.value = tour.id;
      idIn.placeholder = 'id-тура';
      idIn.addEventListener('change', () => {
        const nextId = idIn.value.trim().replace(/\s+/g, '-');
        if (!nextId || nextId === tour.id) {
          idIn.value = tour.id;
          return;
        }
        if (drafts.has(nextId)) {
          showToast(`Тур "${nextId}" уже существует`);
          idIn.value = tour.id;
          return;
        }
        const oldId = tour.id;
        drafts.delete(oldId);
        tour.id = nextId;
        drafts.set(nextId, tour);
        const src = tourSourceFile.get(oldId);
        if (src) {
          tourSourceFile.delete(oldId);
          tourSourceFile.set(nextId, src);
        }
        if (userDraftIds.delete(oldId)) userDraftIds.add(nextId);
        if (existingTourIds.delete(oldId)) existingTourIds.add(nextId);
        if (autoDraftId === oldId) autoDraftId = '';
        selectedTourId = nextId;
        syncLive();
        render();
      });
      rTourId.append(el('span', 'cdt-prop-label', 'ID тура'), idIn);
      if (drafts.size > 1 && !existingTourIds.has(tour.id)) {
        const delTourBtn = el('button', 'cdt-btn-quiet cdt-danger', 'Удалить');
        delTourBtn.type = 'button';
        delTourBtn.addEventListener('click', () => {
          drafts.delete(tour.id);
          userDraftIds.delete(tour.id);
          if (autoDraftId === tour.id) autoDraftId = '';
          selectedTourId = [...drafts.keys()][0] ?? '';
          selectedStepIndex = 0;
          expandedTargetIdx = null;
          inspectedMap.clear();
          matchInfoMap.clear();
          if (isPreviewRunning || liveStepPreview) {
            isPreviewRunning = false;
            liveStepPreview = false;
            void transport.stopTour();
          }
          render();
        });
        rTourId.append(delTourBtn);
      }

      const rMode = el('div', 'cdt-prop-row');
      rMode.append(
        el('span', 'cdt-prop-label', 'Режим'),
        renderSegmented<TourMode>(
          [
            { value: 'tour', label: 'Тур' },
            { value: 'coach', label: 'Подсказка' },
            { value: 'beacons', label: 'Маячки' },
          ],
          tour.mode,
          (val) => {
            tour.mode = val;
            syncLive();
            render();
          },
        ),
      );

      const rStyle = el('div', 'cdt-prop-row');
      rStyle.append(
        el('span', 'cdt-prop-label', 'Стиль'),
        renderSegmented<StylePreset>(
          [
            { value: 'default', label: 'Стандарт' },
            { value: 'tabletop', label: 'Настолка' },
            { value: 'glass', label: 'Стекло' },
            { value: 'midnight', label: 'Полночь' },
            { value: 'high-contrast', label: 'Контраст' },
          ],
          tour.style.preset ?? 'default',
          (val) => {
            if (val === 'default') delete tour.style!.preset;
            else tour.style!.preset = val;
            syncLive();
            render();
          },
        ),
      );

      const rProg = el('div', 'cdt-prop-row');
      rProg.append(
        el('span', 'cdt-prop-label', 'Прогресс'),
        renderSegmented<ProgressStyle>(
          [
            { value: 'counter', label: 'Счётчик' },
            { value: 'bar', label: 'Полоса' },
            { value: 'dots', label: 'Точки' },
            { value: 'none', label: 'Скрыть' },
          ],
          tour.defaults.showProgress ?? 'counter',
          (val) => {
            tour.defaults!.showProgress = val;
            syncLive();
            render();
          },
        ),
      );

      const advChecks = el('div', 'cdt-grid-2');
      const makeCheck = (label: string, checked: boolean, onChange: (v: boolean) => void) => {
        const lbl = el('label', 'cdt-check');
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = checked;
        chk.addEventListener('change', () => {
          onChange(chk.checked);
          syncLive();
        });
        lbl.append(chk, el('span', undefined, label));
        return lbl;
      };

      advChecks.append(
        makeCheck('Затемнять фон', tour.defaults.backdrop ?? true, (v) => {
          tour.defaults!.backdrop = v;
        }),
        makeCheck('Крестик закрытия', tour.defaults.showClose ?? false, (v) => {
          tour.defaults!.showClose = v;
        }),
        makeCheck('Перетаскивание мышью', step.draggable ?? false, (v) => {
          if (v) step.draggable = true;
          else delete step.draggable;
        }),
        makeCheck('Разрешить перекрытие', step.overlap === 'allow', (v) => {
          if (v) step.overlap = 'allow';
          else delete step.overlap;
        }),
      );

      const bottomAdv = el('div', 'cdt-prop-row');
      const colorWrap = el('div', 'cdt-row');
      colorWrap.append(el('span', 'cdt-prop-label', 'Цвет акцента'));
      const sw = document.createElement('input');
      sw.type = 'color';
      sw.className = 'cdt-color-swatch';
      sw.value = tour.style.accentColor && /^#[0-9a-fA-F]{6}$/.test(tour.style.accentColor)
        ? tour.style.accentColor
        : '#6366f1';
      sw.addEventListener('input', () => {
        tour.style!.accentColor = sw.value;
        tour.style!.ringColor = sw.value;
        syncLive(true);
      });
      colorWrap.append(sw);

      const resetProgBtn = el('button', 'cdt-btn cdt-btn-sm', 'Сбросить прогресс');
      resetProgBtn.type = 'button';
      resetProgBtn.addEventListener('click', async () => {
        await transport.resetProgress(tour.id);
        showToast('Прогресс сброшен');
      });

      bottomAdv.append(colorWrap, resetProgBtn);

      // Nested low-priority Adaptive / Responsive disclosure (tucked away inside Advanced)
      const hasResp = Boolean(
        (step.responsive && Object.values(step.responsive).some((r) => r && Object.keys(r).length > 0)) ||
        (tour.responsive && Object.values(tour.responsive).some((r) => r && Object.keys(r).length > 0)),
      );
      const respToggle = el(
        'button',
        'cdt-disclosure',
        `${hasResp ? 'Адаптив (настроен)' : 'Адаптив по экранам'}  ${showResponsive ? '▾' : '▸'}`,
      );
      respToggle.type = 'button';
      respToggle.addEventListener('click', () => {
        showResponsive = !showResponsive;
        render();
      });

      adv.append(rTourId, rMode, rStyle, rProg, advChecks, bottomAdv, respToggle);

      if (showResponsive) {
        const respBox = el('div', 'cdt-drawer');
        const ensureStepResp = (): ResponsiveStepOverride => {
          step.responsive = step.responsive ?? {};
          step.responsive[activeViewport] = step.responsive[activeViewport] ?? {};
          return step.responsive[activeViewport]!;
        };
        const cleanupResp = () => {
          if (step.responsive) {
            for (const key of ['mobile', 'tablet', 'desktop'] as const) {
              const entry = step.responsive[key];
              if (entry && !Object.keys(entry).length) delete step.responsive[key];
            }
            if (!Object.keys(step.responsive).length) delete step.responsive;
          }
          if (tour.responsive) {
            for (const key of ['mobile', 'tablet', 'desktop'] as const) {
              const entry = tour.responsive[key];
              if (entry && !Object.keys(entry).length) delete tour.responsive[key];
            }
            if (!Object.keys(tour.responsive).length) delete tour.responsive;
          }
        };

        const vpSeg = renderSegmented<ViewportBucket>(
          [
            { value: 'desktop', label: 'Десктоп' },
            { value: 'tablet', label: 'Планшет' },
            { value: 'mobile', label: 'Телефон' },
          ],
          activeViewport,
          (val) => {
            activeViewport = val;
            render();
          },
        );
        respBox.append(vpSeg);

        const curResp = step.responsive?.[activeViewport] ?? {};

        // 1. Step enabled on this viewport
        const rVis = el('div', 'cdt-prop-row');
        rVis.append(
          el('span', 'cdt-prop-label', 'Шаг'),
          renderSegmented<'show' | 'hide'>(
            [
              { value: 'show', label: 'Показывать' },
              { value: 'hide', label: 'Скрыть' },
            ],
            curResp.enabled === false ? 'hide' : 'show',
            (val) => {
              const target = ensureStepResp();
              if (val === 'hide') target.enabled = false;
              else delete target.enabled;
              cleanupResp();
              syncLive();
              render();
            },
          ),
        );

        // 2. Placement override
        const rRespPlace = el('div', 'cdt-prop-row');
        rRespPlace.append(
          el('span', 'cdt-prop-label', 'Окно'),
          renderSegmented<'inherit' | Placement>(
            [
              { value: 'inherit', label: 'Общее' },
              { value: 'top', label: 'Верх' },
              { value: 'bottom', label: 'Низ' },
              { value: 'left', label: 'Лево' },
              { value: 'right', label: 'Право' },
              { value: 'center', label: 'Центр' },
            ],
            curResp.placement ?? 'inherit',
            (val) => {
              const target = ensureStepResp();
              if (val === 'inherit') delete target.placement;
              else target.placement = val;
              cleanupResp();
              syncLive();
              render();
            },
          ),
        );

        // 3. Scroll lock override
        const curRespScroll: 'inherit' | 'locked' | 'free' =
          curResp.lockScroll === undefined ? 'inherit' : curResp.lockScroll ? 'locked' : 'free';
        const rRespScroll = el('div', 'cdt-prop-row');
        rRespScroll.append(
          el('span', 'cdt-prop-label', 'Скролл'),
          renderSegmented<'inherit' | 'locked' | 'free'>(
            [
              { value: 'inherit', label: 'Общее' },
              { value: 'locked', label: 'Отключён' },
              { value: 'free', label: 'Разрешён' },
            ],
            curRespScroll,
            (val) => {
              const target = ensureStepResp();
              if (val === 'inherit') delete target.lockScroll;
              else target.lockScroll = val === 'locked';
              cleanupResp();
              syncLive();
              render();
            },
          ),
        );

        // 4. Clicks override
        const curRespClicks: 'inherit' | 'blocked' | 'target' | 'free' =
          curResp.allowInteraction === undefined
            ? 'inherit'
            : curResp.allowInteraction
              ? curResp.backdrop === false
                ? 'free'
                : 'target'
              : 'blocked';
        const rRespClicks = el('div', 'cdt-prop-row');
        rRespClicks.append(
          el('span', 'cdt-prop-label', 'Клики'),
          renderSegmented<'inherit' | 'blocked' | 'target' | 'free'>(
            [
              { value: 'inherit', label: 'Общее' },
              { value: 'blocked', label: 'Блок' },
              { value: 'target', label: 'Цель' },
              { value: 'free', label: 'Свободно' },
            ],
            curRespClicks,
            (val) => {
              const target = ensureStepResp();
              if (val === 'inherit') {
                delete target.allowInteraction;
                delete target.backdrop;
              } else if (val === 'blocked') {
                target.allowInteraction = false;
                delete target.backdrop;
              } else if (val === 'target') {
                target.allowInteraction = true;
                target.backdrop = true;
              } else {
                target.allowInteraction = true;
                target.backdrop = false;
              }
              cleanupResp();
              syncLive();
              render();
            },
          ),
        );

        // 5. Optional alternative selector for this screen
        const rRespSel = el('div', 'cdt-prop-row');
        const selIn = el('input', 'cdt-input cdt-mono');
        selIn.style.flex = '1';
        selIn.placeholder = 'Другой селектор (напр. #mobile-menu)';
        selIn.value = curResp.target ?? '';
        selIn.addEventListener('change', () => {
          const v = selIn.value.trim();
          const target = ensureStepResp();
          if (v) target.target = v;
          else delete target.target;
          cleanupResp();
          syncLive();
          render();
        });
        rRespSel.append(el('span', 'cdt-prop-label', 'Элемент'), selIn);

        // 6. Tour-level disable checkbox for this viewport
        const tourOffRow = el('div', 'cdt-row');
        tourOffRow.style.justifyContent = 'space-between';
        const tourOffLbl = el('label', 'cdt-check');
        const tourOffChk = document.createElement('input');
        tourOffChk.type = 'checkbox';
        tourOffChk.checked = tour.responsive?.[activeViewport]?.enabled === false;
        tourOffChk.addEventListener('change', () => {
          tour.responsive = tour.responsive ?? {};
          tour.responsive[activeViewport] = tour.responsive[activeViewport] ?? {};
          if (tourOffChk.checked) tour.responsive[activeViewport]!.enabled = false;
          else delete tour.responsive[activeViewport]!.enabled;
          cleanupResp();
          syncLive();
          render();
        });
        tourOffLbl.append(tourOffChk, el('span', undefined, 'Отключить весь тур на этом экране'));

        const resetRespBtn = el('button', 'cdt-btn-quiet', 'Сбросить');
        resetRespBtn.type = 'button';
        resetRespBtn.addEventListener('click', () => {
          if (step.responsive) delete step.responsive[activeViewport];
          if (tour.responsive) delete tour.responsive[activeViewport];
          cleanupResp();
          syncLive();
          render();
        });
        tourOffRow.append(tourOffLbl, resetRespBtn);

        respBox.append(rVis, rRespPlace, rRespScroll, rRespClicks, rRespSel, tourOffRow);
        adv.append(respBox);
      }

      wrap.append(adv);
    }

    return wrap;
  };

  const renderConfig = (): HTMLElement => {
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '10px';

    const tour = getCurrentTour();
    const payload: CuelineFileConfig = configScope === 'tour' ? tour : buildBundle();
    const serialized = configFormat === 'yaml'
      ? serializeCuelineYaml(payload)
      : serializeCuelineJson(payload);

    const row = el('div', 'cdt-row');
    row.style.justifyContent = 'space-between';

    const controlsLeft = el('div', 'cdt-row');
    controlsLeft.style.gap = '6px';

    const scopeSeg = renderSegmented<'tour' | 'bundle'>(
      [
        { value: 'tour', label: 'Этот тур' },
        { value: 'bundle', label: 'Все туры' },
      ],
      configScope,
      (val) => {
        configScope = val;
        render();
      },
    );
    scopeSeg.style.width = '148px';

    const fmtSeg = renderSegmented<'yaml' | 'json'>(
      [
        { value: 'yaml', label: 'YAML' },
        { value: 'json', label: 'JSON' },
      ],
      configFormat,
      (val) => {
        configFormat = val;
        render();
      },
    );
    fmtSeg.style.width = '104px';
    controlsLeft.append(scopeSeg, fmtSeg);

    const btns = el('div', 'cdt-row');
    btns.style.gap = '4px';
    const copyBtn = el('button', 'cdt-btn cdt-btn-sm', 'Копировать');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard?.writeText(serialized);
      showToast('Скопировано');
    });

    const dlBtn = el('button', 'cdt-btn cdt-btn-sm', 'Скачать');
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', () => {
      const blob = new Blob([serialized], { type: configFormat === 'yaml' ? 'text/yaml' : 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = configScope === 'tour' ? `${tour.id}.cueline.${configFormat}` : `cueline.config.${configFormat}`;
      a.click();
      URL.revokeObjectURL(url);
    });
    btns.append(copyBtn, dlBtn);
    row.append(controlsLeft, btns);

    // Import existing configs row (file upload, paste YAML/JSON, or pull live from page)
    const importRow = el('div', 'cdt-row');
    importRow.style.gap = '6px';

    const loadFileBtn = el('button', 'cdt-btn cdt-btn-sm', 'Загрузить файл');
    loadFileBtn.type = 'button';
    loadFileBtn.addEventListener('click', () => importFileInput.click());

    const pasteToggleBtn = el('button', showImportBox ? 'cdt-btn cdt-btn-sm cdt-btn-accent' : 'cdt-btn cdt-btn-sm', 'Вставить YAML / JSON');
    pasteToggleBtn.type = 'button';
    pasteToggleBtn.addEventListener('click', () => {
      showImportBox = !showImportBox;
      render();
    });

    const pullPageBtn = el('button', 'cdt-btn cdt-btn-sm', 'Подтянуть со страницы');
    pullPageBtn.type = 'button';
    pullPageBtn.addEventListener('click', async () => {
      const snap = await transport.getSnapshot();
      snapshot = snap;
      let count = 0;
      for (const pageTour of snap.tours) {
        drafts.set(pageTour.id, deepClone(pageTour));
        existingTourIds.add(pageTour.id);
        count++;
      }
      for (const file of snap.files) {
        if (isCuelineBundle(file.config)) {
          for (const ft of file.config.tours) {
            drafts.set(ft.id, deepClone(ft));
            existingTourIds.add(ft.id);
            tourSourceFile.set(ft.id, { path: file.path, isBundle: true });
            count++;
          }
        } else {
          drafts.set(file.config.id, deepClone(file.config));
          existingTourIds.add(file.config.id);
          tourSourceFile.set(file.config.id, { path: file.path, isBundle: false });
          count++;
        }
      }
      showToast(count ? `Подтянуто туров: ${count}` : 'На странице пока нет зарегистрированных туров');
      render();
    });

    importRow.append(loadFileBtn, pasteToggleBtn, pullPageBtn);
    wrap.append(row, importRow);

    if (showImportBox) {
      const box = el('div', 'cdt-drawer');
      const pasteArea = el('textarea', 'cdt-textarea cdt-mono');
      pasteArea.placeholder = 'Вставьте существующий cueline.config.yaml или JSON тура...';
      pasteArea.style.minHeight = '120px';

      const applyRow = el('div', 'cdt-row');
      applyRow.style.justifyContent = 'flex-end';
      const cancelImp = el('button', 'cdt-btn-quiet', 'Отмена');
      cancelImp.type = 'button';
      cancelImp.addEventListener('click', () => {
        showImportBox = false;
        render();
      });
      const applyImp = el('button', 'cdt-btn cdt-btn-sm cdt-btn-primary', 'Загрузить в редактор');
      applyImp.type = 'button';
      applyImp.addEventListener('click', () => {
        importConfigText(pasteArea.value);
      });
      applyRow.append(cancelImp, applyImp);
      box.append(pasteArea, applyRow);
      wrap.append(box);
    }

    wrap.append(el('pre', 'cdt-code-box', serialized));
    return wrap;
  };

  const renderFooter = (): HTMLElement => {
    const foot = el('footer', 'cdt-footer');
    const tour = getCurrentTour();

    const left = el('div', 'cdt-row');
    left.style.gap = '4px';

    if (!isPreviewRunning) {
      const previewBtn = el('button', 'cdt-btn', 'Превью');
      previewBtn.type = 'button';
      previewBtn.title = 'Предпросмотр всего тура с первого шага';
      previewBtn.addEventListener('click', async () => {
        if (isPicking) await finishActivePick(false);
        isPreviewRunning = true;
        liveStepPreview = false;
        selectedStepIndex = 0;
        await transport.registerOrUpdateTour(tour);
        await transport.previewTour(tour, 0);
        const snap = await transport.getSnapshot();
        snapshot = snap;
        if (!snap.state.isRunning) {
          isPreviewRunning = false;
          showToast('Элементы тура не найдены на текущей странице');
        }
        render();
      });
      left.append(previewBtn);
    } else {
      const stopBtn = el('button', 'cdt-btn', 'Стоп');
      stopBtn.type = 'button';
      stopBtn.addEventListener('click', async () => {
        isPreviewRunning = false;
        liveStepPreview = false;
        await transport.stopTour();
        render();
      });

      const prevStepBtn = el('button', 'cdt-btn cdt-btn-sm', '←');
      prevStepBtn.type = 'button';
      prevStepBtn.title = 'Предыдущий шаг';
      prevStepBtn.addEventListener('click', async () => {
        await transport.stepControl('prev');
      });

      const nextStepBtn = el('button', 'cdt-btn cdt-btn-sm', '→');
      nextStepBtn.type = 'button';
      nextStepBtn.title = 'Следующий шаг превью';
      nextStepBtn.addEventListener('click', async () => {
        await transport.stepControl('next');
      });

      left.append(stopBtn, prevStepBtn, nextStepBtn);
    }

    const right = el('div', 'cdt-row');
    right.style.gap = '6px';
    const nextBtn = el('button', 'cdt-btn cdt-btn-accent', '+ Шаг');
    nextBtn.type = 'button';
    nextBtn.title = 'Добавить следующий шаг и выбрать элементы';
    nextBtn.addEventListener('click', async () => {
      if (isPicking) await finishActivePick(false);
      tour.steps.push({ id: nextStepId(tour), title: '', body: '' });
      selectedStepIndex = tour.steps.length - 1;
      expandedTargetIdx = null;
      inspectedMap.clear();
      matchInfoMap.clear();
      activeView = 'builder';
      render();
      await triggerPick();
    });

    const saveBtn = el('button', 'cdt-btn cdt-btn-primary', 'Сохранить');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => void saveConfig());

    right.append(nextBtn, saveBtn);
    foot.append(left, right);
    return foot;
  };

  function render(options?: { resetScroll?: boolean }): void {
    const prevScrollTop = options?.resetScroll ? 0 : bodyEl.scrollTop;
    const prevStepScrollLeft = options?.resetScroll
      ? 0
      : bodyEl.querySelector('.cdt-step-strip')?.scrollLeft ?? 0;
    const prevCodeScrollTop = options?.resetScroll
      ? 0
      : bodyEl.querySelector('.cdt-code-box')?.scrollTop ?? 0;

    topbarSlot.replaceChildren(renderTopbar());
    bodyEl.replaceChildren(activeView === 'config' ? renderConfig() : renderBuilder());
    footerSlot.replaceChildren(renderFooter());

    bodyEl.scrollTop = prevScrollTop;
    const nextStrip = bodyEl.querySelector('.cdt-step-strip');
    if (nextStrip) nextStrip.scrollLeft = prevStepScrollLeft;
    const nextCode = bodyEl.querySelector('.cdt-code-box');
    if (nextCode) nextCode.scrollTop = prevCodeScrollTop;
  }

  // If user clicks any form control in the panel while picking on the page,
  // exit pick mode smoothly WITHOUT destroying the panel DOM / losing input focus.
  shell.addEventListener('pointerdown', (event) => {
    if (!isPicking) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-pick-btn="true"]')) return;
    void finishActivePick(true);
  });

  const unsubUpdate = transport.onUpdate((_event?: CuelineEvent) => {
    void transport.getSnapshot().then((snap) => {
      const originChanged = Boolean(snap.pageOrigin && currentPageOrigin && snap.pageOrigin !== currentPageOrigin);
      snapshot = snap;
      syncDrafts(snap);
      const rootNode = container instanceof ShadowRoot ? container : document;
      const editingField =
        rootNode.activeElement instanceof HTMLInputElement ||
        rootNode.activeElement instanceof HTMLTextAreaElement ||
        rootNode.activeElement instanceof HTMLSelectElement;

      if (originChanged) {
        render({ resetScroll: true });
        return;
      }

      if ((isPreviewRunning || liveStepPreview) && !snap.state.isRunning && !isPicking) {
        isPreviewRunning = false;
        liveStepPreview = false;
        if (!editingField) render();
      } else if (
        isPreviewRunning &&
        snap.state.isRunning &&
        snap.state.stepIndex >= 0 &&
        snap.state.stepIndex !== selectedStepIndex
      ) {
        selectedStepIndex = Math.min(snap.state.stepIndex, getCurrentTour().steps.length - 1);
        if (!editingField) render();
      }
    });
  });

  const unsubMulti = transport.onMultiPickProgress?.((items) => {
    applyPickedItems(items, false);
  });

  void transport.setStudioActive?.(true);
  void refresh();

  return {
    refresh,
    triggerPick: async () => triggerPick(),
    setTab(tab: DevtoolsTab) {
      activeView = tab === 'config' ? 'config' : 'builder';
      render();
    },
    destroy() {
      window.clearTimeout(liveSyncTimer);
      window.clearTimeout(toastTimer);
      void transport.highlightSelector(null);
      if (liveStepPreview || isPreviewRunning) {
        void transport.stopTour();
      }
      void transport.setStudioActive?.(false);
      unsubUpdate();
      unsubMulti?.();
      styleEl.remove();
      shell.remove();
    },
  };
}
