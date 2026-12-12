import type {
  CuelineBundleConfig,
  StepDefaults,
  StyleConfig,
  TourConfig,
  TourLabels,
  TourStep,
  TourTarget,
} from '@cueline/schema';
import { getViewport, isStepEligible, matchesRoute } from './conditions';
import { dockSide, findPopoverPosition } from './geometry';
import type { Rect } from './geometry';
import { animationDurations, SpotlightOverlay } from './overlay';
import { createLocalStorageAdapter } from './storage';
import { appendInline, isSafeMedia, renderRichText } from './tokens';
import type {
  Cueline,
  CuelineContext,
  CuelineEvent,
  CuelineOptions,
  CuelineState,
  StartOptions,
  TourProgress,
} from './types';

const libraryDefaults: Required<StepDefaults> = {
  placement: 'auto',
  padding: 4,
  radius: 'auto',
  animation: 'morph',
  backdrop: true,
  backdropClick: 'ignore',
  missingTarget: 'skip',
  waitForTargetMs: 0,
  allowInteraction: false,
  overlap: 'avoid',
  draggable: false,
  floating: false,
  floatingPosition: 'top-right',
  scroll: 'smooth',
  lockScroll: false,
  showProgress: 'counter',
  showClose: false,
  showSkip: true,
  showPrev: true,
  ringPulse: false,
};

const dictionaries: Record<'en' | 'ru', Required<TourLabels>> = {
  en: { next: 'Next', prev: 'Back', skip: 'Skip tour', done: 'Done', close: 'Close' },
  ru: { next: 'Далее', prev: 'Назад', skip: 'Пропустить', done: 'Готово', close: 'Закрыть' },
};

const announcements: Record<'en' | 'ru', (step: number, total: number, title: string) => string> = {
  en: (step, total, title) => `Step ${step} of ${total}: ${title}`,
  ru: (step, total, title) => `Шаг ${step} из ${total}: ${title}`,
};

const editable = (element: Element | null) =>
  element?.matches('input, textarea, select, [contenteditable="true"]') ?? false;

const isElementVisible = (element: Element) => {
  if (element.hasAttribute('hidden')) return false;
  const style = getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
};

const isBundle = (input: unknown): input is CuelineBundleConfig =>
  Boolean(input && typeof input === 'object' && 'tours' in input && Array.isArray((input as CuelineBundleConfig).tours));

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const easeOut = (progress: number) => 1 - Math.pow(1 - progress, 3);

const interpolateRect = (from: Rect | undefined, to: Rect, progress: number): Rect => {
  const start = from ?? {
    x: to.x + to.width / 2,
    y: to.y + to.height / 2,
    width: 0,
    height: 0,
    radius: to.radius,
  };
  return {
    x: start.x + (to.x - start.x) * progress,
    y: start.y + (to.y - start.y) * progress,
    width: start.width + (to.width - start.width) * progress,
    height: start.height + (to.height - start.height) * progress,
    radius: (start.radius ?? 0) + ((to.radius ?? 0) - (start.radius ?? 0)) * progress,
  };
};

let popoverId = 0;

class CuelineEngine implements Cueline {
  options: CuelineOptions;
  private readonly _tours = new Map<string, TourConfig>();
  private readonly _listeners = new Set<(event: CuelineEvent) => void>();
  private readonly _storage: NonNullable<CuelineOptions['storage']>;
  private _bundleDefaults: Partial<CuelineBundleConfig> = {};
  private _context: CuelineContext;
  private _active: TourConfig | null = null;
  private _index = -1;
  private _lastValidIndex = -1;
  private _missingIndices = new Set<number>();
  private _onlyNewSince = 0;
  private _overlay: SpotlightOverlay | null = null;
  private _popover: HTMLElement | null = null;
  private _beaconsRoot: HTMLDivElement | null = null;
  private _cleanupBeacons: Array<() => void> = [];
  private _liveRegion: HTMLElement | null = null;
  private _targets: Element[] = [];
  private _targetConfigs: TourTarget[] = [];
  private _settings: Required<StepDefaults> = libraryDefaults;
  private _cleanupStep: Array<() => void> = [];
  private _previousFocus: HTMLElement | null = null;
  private _progress: TourProgress = { completedVersion: 0, seenStepIds: [] };
  private _previewing = false;
  private _locale: 'en' | 'ru' | undefined;
  private _transitioning = false;
  private _dragPosition: { x: number; y: number } | null = null;
  private _run = 0;
  private _frame = 0;
  private _beaconFrame = 0;
  private _keyboardCleanup: (() => void) | null = null;
  private _bridgeCleanup: (() => void) | null = null;
  private _studioActive = false;
  private _destroyed = false;

  constructor(options: CuelineOptions = {}) {
    this.options = { ...options };
    this._locale = options.locale;
    this._context = { ...options.context };
    this._storage = options.storage ?? createLocalStorageAdapter(options.storagePrefix);
    this._syncBridge();
  }

  private _syncBridge(): void {
    if (this.options.devtools && typeof window !== 'undefined' && !this._bridgeCleanup) {
      void import('./devtools').then(({ installCuelineBridge }) => {
        if (!this._destroyed && this.options.devtools && !this._bridgeCleanup) {
          this._bridgeCleanup = installCuelineBridge(this);
        }
      });
    } else if (!this.options.devtools && this._bridgeCleanup) {
      this._bridgeCleanup();
      this._bridgeCleanup = null;
    }
  }

  register(config: TourConfig | TourConfig[] | CuelineBundleConfig): () => void {
    let configs: TourConfig[];
    if (isBundle(config)) {
      this._bundleDefaults = {
        locale: config.locale,
        theme: config.theme,
        keyboard: config.keyboard,
        closeOnEscape: config.closeOnEscape,
        style: config.style,
        defaults: config.defaults,
        labels: config.labels,
      };
      configs = config.tours;
    } else {
      configs = Array.isArray(config) ? config : [config];
    }
    for (const tour of configs) this._tours.set(tour.id, tour);
    this._emit({ type: 'change', tourId: null });
    return () => {
      for (const tour of configs) this._tours.delete(tour.id);
      this._emit({ type: 'change', tourId: null });
    };
  }

  configure(partial: Partial<CuelineOptions>): void {
    this.options = {
      ...this.options,
      ...partial,
      ...(partial.defaults ? { defaults: { ...this.options.defaults, ...partial.defaults } } : {}),
      ...(partial.style ? { style: { ...this.options.style, ...partial.style } } : {}),
      ...(partial.labels ? { labels: { ...this.options.labels, ...partial.labels } } : {}),
    };
    if (partial.locale !== undefined) this._locale = partial.locale;
    if (partial.context) this.setContext(partial.context);
    this._syncBridge();
    if (this._active) {
      if (this._active.mode === 'beacons' && this._index < 0) {
        this._updateBeacons();
      } else if (this._index >= 0) {
        void this._show(this._index, false, 1);
      }
    }
    this._emit({ type: 'change', tourId: this._active?.id ?? null });
  }

  async start(tourId: string, options: StartOptions = {}): Promise<boolean> {
    if (typeof window === 'undefined' || this._studioActive) return false;
    const tour = this._tours.get(tourId);
    if (!tour) {
      this._report(new Error(`Tour "${tourId}" is not registered.`));
      return false;
    }
    if (!matchesRoute(tour.route, location.pathname)) return false;
    this._progress = await this._storage.get(tourId) ?? { completedVersion: 0, seenStepIds: [] };
    this._onlyNewSince = options.onlyNew ? this._progress.completedVersion : 0;
    if (options.onlyNew && this._progress.completedVersion >= tour.version) return false;
    return this._begin(tour, options.stepIndex, false);
  }

  async preview(config: TourConfig, stepIndex?: number): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    this._onlyNewSince = 0;
    this._progress = { completedVersion: 0, seenStepIds: [] };
    return this._begin(config, stepIndex ?? 0, true);
  }

  private async _begin(tour: TourConfig, stepIndex: number | undefined, previewing: boolean): Promise<boolean> {
    if (!previewing && tour.responsive?.[getViewport(window.innerWidth)]?.enabled === false) return false;
    this.stop();
    this._destroyed = false;
    this._previewing = previewing;
    this._active = tour;
    this._index = -1;
    this._lastValidIndex = -1;
    this._missingIndices.clear();
    this._run++;
    const eligible = this._eligibleIndices();
    if (!eligible.length) {
      this._active = null;
      this._previewing = false;
      return false;
    }
    this._previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this._emit({ type: 'start', tourId: tour.id, mode: tour.mode });
    this._bindKeyboard();
    if (tour.mode === 'beacons') {
      this._mountBeacons();
      if (stepIndex !== undefined && stepIndex >= 0) {
        await this._show(stepIndex, false, 1);
      }
      return this._active?.id === tour.id;
    }
    await this._show(stepIndex ?? 0, !previewing, 1);
    return this._active?.id === tour.id;
  }

  async next(): Promise<void> {
    if (!this._active) return;
    const next = this._findEligible(this._index + 1, 1);
    if (next < 0) await this._complete();
    else await this._show(next, true, 1);
  }

  async previous(): Promise<void> {
    if (!this._active) return;
    const previous = this._findValidPrevious(this._index - 1);
    if (previous >= 0) await this._show(previous, true, -1);
  }

  async goToStep(stepIndex: number): Promise<void> {
    if (!this._active || !Number.isInteger(stepIndex)) return;
    const bounded = Math.max(0, Math.min(stepIndex, this._active.steps.length - 1));
    await this._show(bounded, true, bounded < this._index ? -1 : 1);
  }

  async skip(): Promise<void> {
    if (!this._active) return;
    if (!this._previewing) {
      this._progress = { ...this._progress, dismissedAt: Date.now() };
      await this._storage.set(this._active.id, this._progress);
    }
    this._finish('skip');
  }

  stop(): void {
    if (!this._active) return;
    this._finish('stop');
  }

  private async _complete(): Promise<void> {
    if (!this._active) return;
    const tour = this._active;
    if (!this._previewing) {
      this._progress = { ...this._progress, completedVersion: Math.max(this._progress.completedVersion, tour.version) };
      await this._storage.set(tour.id, this._progress);
    }
    this._finish('complete');
  }

  private _finish(type: 'complete' | 'skip' | 'stop'): void {
    const tourId = this._active?.id;
    if (!tourId) return;
    this._run++;
    this._clearStep();
    this._clearBeacons();
    this._overlay?.destroy();
    this._overlay = null;
    this._liveRegion?.remove();
    this._liveRegion = null;
    this._keyboardCleanup?.();
    this._keyboardCleanup = null;
    this._active = null;
    this._index = -1;
    this._lastValidIndex = -1;
    this._missingIndices.clear();
    this._previewing = false;
    this._transitioning = false;
    if (this._previousFocus?.isConnected) this._previousFocus.focus();
    this._previousFocus = null;
    this._emit({ type, tourId });
  }

  private _eligibleIndices(): number[] {
    if (!this._active) return [];
    const viewport = getViewport(window.innerWidth);
    const indices: number[] = [];
    for (let index = 0; index < this._active.steps.length; index++) {
      if (isStepEligible(this._active.steps[index]!, this._context, viewport, this._onlyNewSince)) {
        indices.push(index);
      }
    }
    return indices;
  }

  private _visibleEligibleIndices(): number[] {
    return this._eligibleIndices().filter((index) => !this._missingIndices.has(index));
  }

  private _findEligible(start: number, direction: 1 | -1): number {
    if (!this._active) return -1;
    const viewport = getViewport(window.innerWidth);
    for (let index = start; index >= 0 && index < this._active.steps.length; index += direction) {
      if (isStepEligible(this._active.steps[index]!, this._context, viewport, this._onlyNewSince)) return index;
    }
    return -1;
  }

  private _findValidPrevious(start: number): number {
    for (let index = this._findEligible(start, -1); index >= 0; index = this._findEligible(index - 1, -1)) {
      if (!this._missingIndices.has(index)) return index;
    }
    return -1;
  }

  private _modeDefaults(tour: TourConfig, eligibleCount: number): Partial<StepDefaults> {
    if (tour.mode === 'coach') {
      return {
        backdrop: false,
        allowInteraction: true,
        ringPulse: true,
        showClose: true,
        showSkip: false,
        showPrev: eligibleCount > 1,
        showProgress: eligibleCount > 1 ? 'counter' : 'none',
      };
    }
    if (tour.mode === 'beacons') {
      return {
        backdrop: false,
        allowInteraction: true,
        ringPulse: true,
        showClose: true,
        showSkip: eligibleCount > 1,
        showPrev: eligibleCount > 1,
        showProgress: eligibleCount > 1 ? 'dots' : 'none',
      };
    }
    return {};
  }

  private _mergedStyle(tour: TourConfig): StyleConfig | undefined {
    const merged = { ...this._bundleDefaults.style, ...this.options.style, ...tour.style };
    return Object.keys(merged).length ? merged : undefined;
  }

  private async _show(requestedIndex: number, animate = true, direction: 1 | -1 = 1): Promise<void> {
    const tour = this._active;
    if (!tour) return;
    const index = this._findEligible(requestedIndex, direction);
    if (index < 0) {
      if (direction === 1) await this._complete();
      else if (this._lastValidIndex >= 0 && !this._popover) await this._show(this._lastValidIndex, false, 1);
      return;
    }
    const run = ++this._run;
    const step = tour.steps[index]!;
    const vp = getViewport(window.innerWidth);
    const tourResp = tour.responsive?.[vp];
    const stepResp = step.responsive?.[vp];
    const pickDefaults = (obj?: Record<string, unknown>) =>
      obj ? Object.fromEntries(Object.entries(obj).filter(([key, val]) => key in libraryDefaults && val !== undefined)) : {};
    const eligibleCount = this._visibleEligibleIndices().length || 1;
    this._settings = {
      ...libraryDefaults,
      ...this._modeDefaults(tour, eligibleCount),
      ...this._bundleDefaults.defaults,
      ...this.options.defaults,
      ...tour.defaults,
      ...pickDefaults(tourResp),
      ...pickDefaults(step),
      ...pickDefaults(stepResp),
    } as Required<StepDefaults>;
    if (step.advanceOn) this._settings.allowInteraction = true;
    const reduced = reducedMotion();
    const animateSequence = animate && this._settings.animation !== 'none' && !reduced;
    const hadPopover = Boolean(this._popover);
    this._dragPosition = null;
    this._transitioning = animateSequence;
    if (hadPopover && animateSequence && this._popover) {
      this._popover.classList.add('cl-leaving');
      await delay(animationDurations.leave);
      if (run !== this._run || !this._active) return;
    }
    this._clearStep();
    this._index = index;
    const configs: TourTarget[] =
      stepResp?.targets ??
      (stepResp?.target ? [{ selector: stepResp.target, primary: true }] : undefined) ??
      step.targets ??
      (step.target ? [{ selector: step.target, primary: true }] : []);
    const targets = await this._resolveTargets(configs, this._settings.waitForTargetMs);
    if (run !== this._run || !this._active) return;
    if (configs.length && !targets) {
      this._warn(`Step "${step.id}" has a missing target.`);
      if (this._settings.missingTarget === 'skip') {
        this._missingIndices.add(index);
        await this._show(index + direction, animate, direction);
        return;
      }
      if (this._settings.missingTarget === 'error') {
        this._report(new Error(`Tour "${tour.id}", step "${step.id}": target not found.`));
        this.stop();
        return;
      }
    } else {
      this._missingIndices.delete(index);
    }
    this._lastValidIndex = index;
    this._targets = targets ?? [];
    this._targetConfigs = targets ? configs : [];
    const primaryIndex = Math.max(0, this._targetConfigs.findIndex((target) => target.primary));
    const primary = this._targets[primaryIndex];
    if (!this._overlay) {
      this._overlay = new SpotlightOverlay(this.options.zIndex ?? 9990, this._settings.allowInteraction, () => {
        if (this._settings.backdropClick === 'close') void this.skip();
        else if (this._settings.backdropClick === 'next') void this.next();
      });
    }
    const style = this._mergedStyle(tour);
    this._overlay.configure(this._settings.backdrop, this._settings.allowInteraction, this._settings.ringPulse, style);
    await this._runVisualTransition(primary, this._settings.animation, animateSequence, run);
    if (run !== this._run || !this._active) return;
    const title = this._renderPopover(step, index, true, style);
    this._transitioning = animateSequence && Boolean(this._popover);
    this._bindInteractionGuard();
    this._bindAdvance(step);
    await this._fitPopover(run, animateSequence);
    if (run !== this._run || !this._active) return;
    this._bindScrollLock();
    this._trackGeometry();
    this._updateGeometry();
    if (!this._previewing) {
      this._progress = { ...this._progress, seenStepIds: [...new Set([...this._progress.seenStepIds, step.id])] };
      await this._storage.set(tour.id, this._progress);
    }
    this._updateBeacons();
    if (this._popover) {
      if (animateSequence) {
        await this._nextFrame();
        if (run !== this._run || !this._active || !this._popover) return;
      } else {
        this._popover.classList.add('cl-instant');
      }
      this._popover.classList.remove('cl-awaiting-reveal');
      const activeEl = document.activeElement;
      const keepFocus =
        this._previewing ||
        (tour.mode === 'coach' && editable(activeEl)) ||
        Boolean(activeEl?.closest?.('cueline-devtools-host'));
      if (!keepFocus) {
        this._popover.focus({ preventScroll: true });
      }
    }
    this._transitioning = false;
    this._announce(tour, index, title);
    if (tour.mode === 'beacons') this._emit({ type: 'beacon-open', tourId: tour.id, stepIndex: index });
    this._emit({ type: 'step', tourId: tour.id, step, stepIndex: index });
  }

  private _mountBeacons(): void {
    this._clearBeacons();
    const root = document.createElement('div');
    root.className = 'cl-beacons';
    root.style.setProperty('--cl-z-index', String(this.options.zIndex ?? 9990));
    const style = this._active ? this._mergedStyle(this._active) : undefined;
    if (style?.accentColor) root.style.setProperty('--cl-accent', style.accentColor);
    if (style?.ringColor) root.style.setProperty('--cl-ring', style.ringColor);
    if (style?.preset) root.dataset.preset = style.preset;
    document.body.append(root);
    this._beaconsRoot = root;
    const schedule = () => {
      cancelAnimationFrame(this._beaconFrame);
      this._beaconFrame = requestAnimationFrame(() => this._updateBeacons());
    };
    const mutation = new MutationObserver((records) => {
      if (records.every((record) => root.contains(record.target) || this._popover?.contains(record.target) || this._overlay?.root.contains(record.target))) {
        return;
      }
      schedule();
    });
    mutation.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    this._cleanupBeacons.push(() => {
      mutation.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      cancelAnimationFrame(this._beaconFrame);
    });
    this._updateBeacons();
  }

  private _updateBeacons(): void {
    const root = this._beaconsRoot;
    const tour = this._active;
    if (!root || !tour || tour.mode !== 'beacons') return;
    root.replaceChildren();
    const indices = this._eligibleIndices();
    for (const stepIndex of indices) {
      const step = tour.steps[stepIndex]!;
      const selector = step.targets?.find((t) => t.primary)?.selector ?? step.targets?.[0]?.selector ?? step.target;
      if (!selector) continue;
      let target: Element | null = null;
      try {
        target = document.querySelector(selector);
      } catch {
        continue;
      }
      if (!target || !isElementVisible(target)) continue;
      const bounds = target.getBoundingClientRect();
      const pos = step.beaconPosition ?? 'top-right';
      const x = pos.endsWith('left') ? bounds.left + 4 : pos.endsWith('right') ? bounds.right - 4 : bounds.left + bounds.width / 2;
      const y = pos.startsWith('top') ? bounds.top + 4 : pos.startsWith('bottom') ? bounds.bottom - 4 : bounds.top + bounds.height / 2;
      const button = document.createElement('button');
      button.type = 'button';
      const seen = this._progress.seenStepIds.includes(step.id);
      const active = this._index === stepIndex;
      button.className = `cl-beacon${seen ? ' cl-beacon-seen' : ''}${active ? ' cl-beacon-active' : ''}`;
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      const rawTitle = this.options.resolveText?.(step.title) ?? step.title;
      button.setAttribute('aria-label', rawTitle || step.id);
      button.setAttribute('aria-expanded', String(active));
      const pulse = document.createElement('span');
      pulse.className = 'cl-beacon-pulse';
      const dot = document.createElement('span');
      dot.className = 'cl-beacon-dot';
      button.append(pulse, dot);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        if (this._index === stepIndex && this._popover) {
          this._closeBeaconPopover();
        } else {
          void this._show(stepIndex, true, 1);
        }
      });
      root.append(button);
    }
  }

  private _closeBeaconPopover(): void {
    if (!this._active || this._active.mode !== 'beacons') return;
    const previousIndex = this._index;
    const tour = this._active;
    this._clearStep();
    this._overlay?.destroy();
    this._overlay = null;
    this._index = -1;
    this._updateBeacons();
    if (previousIndex >= 0) this._emit({ type: 'beacon-close', tourId: tour.id, stepIndex: previousIndex });
    const eligible = this._eligibleIndices();
    if (!this._previewing && eligible.length && eligible.every((idx) => this._progress.seenStepIds.includes(tour.steps[idx]!.id))) {
      void this._complete();
    }
  }

  private _clearBeacons(): void {
    for (const cleanup of this._cleanupBeacons) cleanup();
    this._cleanupBeacons = [];
    this._beaconsRoot?.remove();
    this._beaconsRoot = null;
  }

  private async _runVisualTransition(
    primary: Element | undefined,
    animation: 'morph' | 'fade' | 'none',
    animated: boolean,
    run: number,
  ): Promise<void> {
    const overlay = this._overlay;
    if (!overlay) return;
    const scrollMode = this._settings.scroll;
    if (!animated) {
      if (primary && scrollMode !== 'none') {
        primary.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
        const delta = this._targetFitDelta();
        if (delta) window.scrollBy({ top: delta, behavior: 'auto' });
      }
      overlay.render(this._measureTargets());
      return;
    }
    const from = overlay.getRects();
    const started = performance.now();
    const duration = animation === 'fade'
      ? animationDurations.fade
      : animation === 'morph' ? animationDurations.morph : 0;
    let scrollDone = true;
    let scrolling: Promise<void> = Promise.resolve();
    if (primary && scrollMode !== 'none') {
      if (scrollMode === 'smooth') {
        scrollDone = false;
        scrolling = this._scrollAndWait(primary, run).then(() => {
          scrollDone = true;
        });
      } else {
        primary.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
        const delta = this._targetFitDelta();
        if (delta) window.scrollBy({ top: delta, behavior: 'auto' });
      }
    }
    const fading = animation === 'fade' ? overlay.fadeIn() : Promise.resolve();
    await new Promise<void>((resolve) => {
      const tick = () => {
        if (run !== this._run) {
          resolve();
          return;
        }
        const progress = duration ? Math.min(1, (performance.now() - started) / duration) : 1;
        const eased = easeOut(progress);
        const current = this._measureTargets();
        if (animation === 'morph' && progress < 1) {
          overlay.render(current.map((rect, index) => interpolateRect(from[index], rect, eased)));
        } else {
          overlay.render(current);
        }
        if (scrollDone && progress >= 1) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await Promise.all([scrolling, fading]);
  }

  private _watchScroll(run: number): Promise<void> {
    return new Promise((resolve) => {
      let quiet = 0;
      let maximum = 0;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(quiet);
        window.clearTimeout(maximum);
        window.removeEventListener('scroll', onScroll, true);
        document.removeEventListener('scrollend', finish, true);
        resolve();
      };
      const onScroll = () => {
        if (run !== this._run) return finish();
        window.clearTimeout(quiet);
        quiet = window.setTimeout(finish, 48);
      };
      maximum = window.setTimeout(finish, animationDurations.scrollMax);
      quiet = window.setTimeout(finish, 48);
      window.addEventListener('scroll', onScroll, true);
      document.addEventListener('scrollend', finish, true);
    });
  }

  private async _scrollAndWait(primary: Element, run: number): Promise<void> {
    const first = this._watchScroll(run);
    primary.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    await first;
    if (run !== this._run) return;
    const delta = this._targetFitDelta();
    if (!delta) return;
    const second = this._watchScroll(run);
    window.scrollBy({ top: delta, behavior: 'smooth' });
    await second;
  }

  private _targetFitDelta(): number {
    const rects = this._measureTargets();
    if (!rects.length) return 0;
    const margin = 12;
    const viewport = window.innerHeight;
    const top = Math.min(...rects.map((rect) => rect.y));
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
    let delta = 0;
    if (bottom > viewport - margin) delta = bottom - (viewport - margin);
    if (top - delta < margin) delta = top - margin;
    const maximum = Math.max(0, document.documentElement.scrollHeight - viewport);
    const current = window.scrollY;
    return Math.max(0, Math.min(maximum, current + delta)) - current;
  }

  private _followScroll(scrolling: Promise<void>, run: number): Promise<void> {
    let done = false;
    void scrolling.then(() => {
      done = true;
    });
    return new Promise((resolve) => {
      const tick = () => {
        if (run !== this._run) {
          resolve();
          return;
        }
        this._overlay?.render(this._measureTargets());
        if (done) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  private _fitScrollDelta(rects: Rect[], naturalHeight: number): number {
    if (!rects.length) return 0;
    const placement = this._settings.placement;
    if (placement === 'left' || placement === 'right' || placement === 'center') return 0;
    const viewport = window.innerHeight;
    const margin = 12;
    const top = Math.min(...rects.map((rect) => rect.y));
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
    if (bottom - top > viewport - margin * 2) return 0;
    const needed = Math.ceil(naturalHeight) + 27;
    const maximum = Math.max(0, document.documentElement.scrollHeight - viewport);
    const current = window.scrollY;
    const allowedLow = bottom - (viewport - margin);
    const allowedHigh = top - margin;
    const sides: Array<'top' | 'bottom'> = placement === 'top'
      ? ['top']
      : placement === 'bottom' ? ['bottom'] : ['top', 'bottom'];
    const fitting = sides.map((candidate) => {
      const raw = candidate === 'top' ? top - needed : bottom - (viewport - needed);
      const delta = Math.max(0, Math.min(maximum, current + raw)) - current;
      const bounded = Math.max(0, Math.min(maximum, current + Math.max(allowedLow, Math.min(allowedHigh, delta)))) - current;
      const space = candidate === 'top' ? top - bounded : viewport - (bottom - bounded);
      return { delta: bounded, fits: space >= needed };
    }).filter((candidate) => candidate.fits).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    return fitting[0]?.delta ?? 0;
  }

  private async _fitPopover(run: number, animated: boolean): Promise<void> {
    if (!this._popover || this._settings.floating || this._settings.overlap === 'allow' || this._settings.scroll === 'none') return;
    this._popover.style.maxHeight = '';
    const naturalHeight = this._popover.offsetHeight || 180;
    const delta = this._fitScrollDelta(this._measureTargets(), naturalHeight);
    if (!delta) return;
    if (!animated || this._settings.scroll === 'auto') {
      window.scrollBy({ top: delta, behavior: 'auto' });
      this._overlay?.render(this._measureTargets());
      return;
    }
    const scrolling = this._watchScroll(run);
    window.scrollBy({ top: delta, behavior: 'smooth' });
    await this._followScroll(scrolling, run);
  }

  private _nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  private async _resolveTargets(configs: TourTarget[], wait: number): Promise<Element[] | null> {
    const query = () => {
      try {
        const elements = configs.map((config) => document.querySelector(config.selector));
        return elements.every((element): element is Element => element !== null && isElementVisible(element))
          ? elements
          : null;
      } catch {
        return null;
      }
    };
    const immediate = query();
    if (immediate || !configs.length || wait === 0) return immediate;
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        observer.disconnect();
        resolve(query());
      }, wait);
      const observer = new MutationObserver(() => {
        const result = query();
        if (result) {
          clearTimeout(timeout);
          observer.disconnect();
          resolve(result);
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden'],
      });
    });
  }

  private _localeFor(tour?: TourConfig): 'en' | 'ru' {
    return this._locale ?? tour?.locale ?? this._bundleDefaults.locale ?? 'en';
  }

  private _labels(tour: TourConfig): Required<TourLabels> {
    return {
      ...dictionaries[this._localeFor(tour)],
      ...this._bundleDefaults.labels,
      ...this.options.labels,
      ...tour.labels,
    };
  }

  private _stepPosition(index: number): { current: number; total: number } {
    const visible = this._visibleEligibleIndices();
    const pos = visible.indexOf(index);
    return {
      current: pos >= 0 ? pos + 1 : index + 1,
      total: Math.max(1, visible.length || this._active?.steps.length || 1),
    };
  }

  private _applyPopoverStyle(popover: HTMLElement, style?: StyleConfig): void {
    const setVar = (name: string, value?: string | number, unit = '') => {
      if (value !== undefined) popover.style.setProperty(name, `${value}${unit}`);
    };
    if (style?.preset) popover.dataset.preset = style.preset;
    setVar('--cl-accent', style?.accentColor);
    setVar('--cl-accent-text', style?.accentTextColor);
    setVar('--cl-surface', style?.surfaceColor);
    setVar('--cl-text', style?.textColor);
    setVar('--cl-muted', style?.mutedColor);
    setVar('--cl-border', style?.borderColor);
    setVar('--cl-radius', style?.borderRadius, 'px');
    setVar('--cl-max-width', style?.maxWidth, 'px');
  }

  private _renderPopover(step: TourStep, index: number, hidden: boolean, style?: StyleConfig): string {
    const tour = this._active!;
    const stepResp = step.responsive?.[getViewport(window.innerWidth)];
    const rawTitle = stepResp?.title ?? step.title;
    const rawBody = stepResp?.body ?? step.body;
    const title = this.options.resolveText?.(rawTitle) ?? rawTitle;
    const body = this.options.resolveText?.(rawBody) ?? rawBody;
    const labels = this._labels(tour);
    const locale = this._localeFor(tour);
    const { total } = this._stepPosition(index);
    const onClose = () => {
      if (tour.mode === 'beacons') this._closeBeaconPopover();
      else void this.skip();
    };
    let popover: HTMLElement | null | void;
    if (this.options.renderPopover) {
      popover = this.options.renderPopover({
        step,
        stepIndex: index,
        totalSteps: total,
        title,
        body,
        labels,
        next: () => void this.next(),
        previous: () => void this.previous(),
        skip: () => void this.skip(),
        close: onClose,
      });
    } else {
      popover = this._defaultPopover(step, title, body, labels, index, onClose);
    }
    if (!popover) return title;
    this._popover = popover;
    popover.classList.add('cl-popover');
    popover.dataset.theme = this._resolveTheme(tour);
    popover.dataset.mode = tour.mode;
    this._applyPopoverStyle(popover, style);
    popover.lang = locale;
    popover.style.zIndex = String((this.options.zIndex ?? 9990) + 1);
    popover.tabIndex = -1;
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-modal', String(this._settings.backdrop && !this._settings.allowInteraction));
    if (hidden) popover.classList.add('cl-awaiting-reveal');
    document.body.append(popover);
    if (this._settings.draggable) this._bindDrag(popover);
    if (!hidden) popover.focus({ preventScroll: true });
    return title;
  }

  private _bindDrag(popover: HTMLElement): void {
    popover.classList.add('cl-draggable');
    popover.onpointerdown = (event) => {
      if (event.button || (event.target instanceof Element && event.target.closest('button,a,input,textarea,select,[contenteditable="true"]'))) return;
      const box = popover.getBoundingClientRect();
      const offsetX = event.clientX - box.left;
      const offsetY = event.clientY - box.top;
      const onMove = (moveEvent: PointerEvent) => {
        const x = Math.max(4, Math.min(window.innerWidth - box.width - 4, moveEvent.clientX - offsetX));
        const y = Math.max(4, Math.min(window.innerHeight - box.height - 4, moveEvent.clientY - offsetY));
        this._dragPosition = { x, y };
        popover.style.left = `${x}px`;
        popover.style.top = `${y}px`;
        popover.dataset.placement = 'dragged';
      };
      const onUp = () => {
        popover.classList.remove('cl-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      popover.classList.add('cl-dragging');
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      event.preventDefault();
    };
  }

  private _bindAdvance(step: TourStep): void {
    const advance = step.advanceOn;
    if (!advance) return;
    let elements: Element[] = [];
    if (advance.selector) {
      try {
        elements = Array.from(document.querySelectorAll(advance.selector));
      } catch {
        this._warn(`Invalid advanceOn selector "${advance.selector}".`);
      }
    } else {
      elements = [...this._targets];
    }
    if (!elements.length) return;
    const eventName = advance.event ?? 'click';
    let triggered = false;
    const handler = () => {
      if (triggered) return;
      triggered = true;
      void this.next();
    };
    for (const target of elements) target.addEventListener(eventName, handler);
    this._cleanupStep.push(() => {
      for (const target of elements) target.removeEventListener(eventName, handler);
    });
  }

  private _announce(tour: TourConfig, index: number, title: string): void {
    if (!this._liveRegion) {
      this._liveRegion = document.createElement('div');
      this._liveRegion.className = 'cl-sr-only';
      this._liveRegion.setAttribute('aria-live', 'polite');
      this._liveRegion.setAttribute('aria-atomic', 'true');
      document.body.append(this._liveRegion);
    }
    const { current, total } = this._stepPosition(index);
    this._liveRegion.lang = this._localeFor(tour);
    this._liveRegion.textContent = announcements[this._localeFor(tour)](current, total, title);
  }

  private _defaultPopover(
    step: TourStep,
    title: string,
    body: string,
    labels: Required<TourLabels>,
    index: number,
    onClose: () => void,
  ): HTMLElement {
    const popover = document.createElement('section');
    const id = `cl-popover-${++popoverId}`;
    if (this._settings.showClose) popover.classList.add('cl-has-close');
    const { current, total } = this._stepPosition(index);
    const progressMode = this._settings.showProgress;
    if (progressMode === 'counter' || progressMode === 'both') {
      const counter = document.createElement('span');
      counter.className = 'cl-counter';
      counter.textContent = `${current} / ${total}`;
      popover.append(counter);
    }
    if (progressMode === 'bar' || progressMode === 'both') {
      const track = document.createElement('div');
      track.className = 'cl-progress-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = 'cl-progress-fill';
      fill.style.width = `${Math.round((current / total) * 100)}%`;
      track.append(fill);
      popover.append(track);
    }
    const mediaNode = step.media ? this._createMediaNode(step.media, this._active!) : null;
    if (mediaNode && step.media?.position === 'top') {
      popover.prepend(mediaNode);
    }
    if (title) {
      const heading = document.createElement('h2');
      heading.id = `${id}-title`;
      heading.className = 'cl-title';
      appendInline(heading, title, this._tokenEnvironment());
      popover.setAttribute('aria-labelledby', heading.id);
      popover.append(heading);
    }
    if (body) {
      const content = document.createElement('div');
      content.id = `${id}-body`;
      content.className = 'cl-body';
      renderRichText(content, body, this._tokenEnvironment());
      popover.setAttribute('aria-describedby', content.id);
      popover.append(content);
    }
    if (mediaNode && step.media?.position !== 'top') {
      popover.append(mediaNode);
    }
    const controls = document.createElement('div');
    controls.className = 'cl-controls';
    if (this._settings.showSkip) {
      controls.append(this._button(labels.skip, 'cl-skip', () => void this.skip()));
    } else if (progressMode === 'dots') {
      controls.append(this._renderDots(current, total));
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'cl-controls-spacer';
      controls.append(spacer);
    }
    if (progressMode === 'dots' && this._settings.showSkip) {
      popover.insertBefore(this._renderDots(current, total), popover.firstChild);
    }
    if (this._settings.showPrev) {
      const previous = this._button(labels.prev, 'cl-secondary', () => void this.previous());
      previous.disabled = this._findValidPrevious(index - 1) < 0;
      controls.append(previous);
    }
    const isLast = this._findEligible(index + 1, 1) < 0;
    const next = this._button(isLast ? labels.done : labels.next, 'cl-next', () => void this.next());
    controls.append(next);
    popover.append(controls);
    if (this._settings.showClose) {
      const close = this._button('×', 'cl-close', onClose);
      close.setAttribute('aria-label', labels.close);
      popover.append(close);
    }
    return popover;
  }

  private _createMediaNode(media: NonNullable<TourStep['media']>, tour: TourConfig): HTMLElement | null {
    if (!isSafeMedia(media.src)) return null;
    const locale = this._localeFor(tour);
    const wrap = document.createElement('div');
    wrap.className = 'cl-media-wrap';
    wrap.dataset.position = media.position ?? 'bottom';
    const fit = media.fit ?? 'cover';

    if (media.type === 'video') {
      const video = document.createElement('video');
      video.className = 'cl-media';
      video.src = media.src;
      video.controls = media.controls ?? true;
      video.loop = media.loop ?? true;
      video.muted = media.muted ?? true;
      video.autoplay = media.autoplay ?? false;
      video.playsInline = true;
      if (media.aspectRatio) video.style.aspectRatio = media.aspectRatio;
      video.style.objectFit = fit;
      if (media.maxHeight) video.style.maxHeight = `${media.maxHeight}px`;
      wrap.append(video);
      if (media.expandable) {
        const bar = document.createElement('div');
        bar.className = 'cl-media-bar';
        bar.append(this._mediaBtn(locale === 'ru' ? 'Увеличить' : 'Expand', () => this._openLightbox(media, tour)));
        wrap.append(bar);
      }
      return wrap;
    }

    const img = document.createElement('img');
    img.className = 'cl-media';
    img.src = media.src;
    img.alt = media.alt ? (this.options.resolveText?.(media.alt) ?? media.alt) : '';
    if (media.aspectRatio) img.style.aspectRatio = media.aspectRatio;
    img.style.objectFit = fit;
    if (media.maxHeight) img.style.maxHeight = `${media.maxHeight}px`;
    if (media.expandable) {
      img.style.cursor = 'zoom-in';
      img.addEventListener('click', () => this._openLightbox(media, tour));
    }
    wrap.append(img);

    if (media.controls || media.expandable) {
      const bar = document.createElement('div');
      bar.className = 'cl-media-bar';
      let paused = false;
      let frozenCanvas: HTMLCanvasElement | null = null;
      const pauseLabel = locale === 'ru' ? 'Пауза' : 'Pause';
      const playLabel = locale === 'ru' ? 'Пуск' : 'Play';

      if (media.controls) {
        const toggleBtn = this._mediaBtn(pauseLabel, () => {
          if (!paused) {
            const w = img.naturalWidth || img.clientWidth || 320;
            const h = img.naturalHeight || img.clientHeight || 180;
            const canvas = document.createElement('canvas');
            canvas.className = 'cl-media';
            canvas.width = w;
            canvas.height = h;
            if (media.aspectRatio) canvas.style.aspectRatio = media.aspectRatio;
            canvas.style.objectFit = fit;
            if (media.maxHeight) canvas.style.maxHeight = `${media.maxHeight}px`;
            const ctx = canvas.getContext('2d');
            try {
              ctx?.drawImage(img, 0, 0, w, h);
            } catch {
              // Ignore tainted cross-origin canvas errors gracefully
            }
            frozenCanvas = canvas;
            wrap.insertBefore(canvas, img);
            img.style.display = 'none';
            paused = true;
            toggleBtn.textContent = playLabel;
          } else {
            frozenCanvas?.remove();
            frozenCanvas = null;
            img.style.display = '';
            paused = false;
            toggleBtn.textContent = pauseLabel;
          }
        });
        const replayBtn = this._mediaBtn(locale === 'ru' ? 'Повтор' : 'Replay', () => {
          if (paused) {
            frozenCanvas?.remove();
            frozenCanvas = null;
            img.style.display = '';
            paused = false;
            toggleBtn.textContent = pauseLabel;
          }
          const src = img.src;
          img.src = '';
          img.src = src;
        });
        bar.append(toggleBtn, replayBtn);
      }

      if (media.expandable) {
        bar.append(this._mediaBtn(locale === 'ru' ? 'Увеличить' : 'Expand', () => this._openLightbox(media, tour)));
      }
      wrap.append(bar);
    }
    return wrap;
  }

  private _mediaBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cl-media-btn';
    btn.textContent = label;
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      onClick();
    });
    return btn;
  }

  private _openLightbox(media: NonNullable<TourStep['media']>, tour: TourConfig): void {
    const locale = this._localeFor(tour);
    const box = document.createElement('div');
    box.className = 'cl-lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.style.zIndex = String((this.options.zIndex ?? 9990) + 3);
    const node = document.createElement(media.type === 'video' ? 'video' : 'img');
    node.src = media.src;
    if (node instanceof HTMLVideoElement) {
      node.controls = true;
      node.autoplay = true;
      node.loop = media.loop ?? true;
    } else {
      node.alt = media.alt ? (this.options.resolveText?.(media.alt) ?? media.alt) : '';
    }
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cl-lightbox-close';
    closeBtn.textContent = locale === 'ru' ? 'Закрыть' : 'Close';
    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      box.remove();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    };
    closeBtn.addEventListener('click', close);
    box.addEventListener('click', (event) => {
      if (event.target === box) close();
    });
    document.addEventListener('keydown', onKey, true);
    box.append(closeBtn, node);
    document.body.append(box);
    this._cleanupStep.push(close);
  }

  private _renderDots(current: number, total: number): HTMLElement {
    const dots = document.createElement('div');
    dots.className = 'cl-dots';
    dots.setAttribute('aria-hidden', 'true');
    const visible = this._visibleEligibleIndices();
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.tabIndex = -1;
      dot.className = i + 1 === current ? 'cl-dot cl-dot-active' : i + 1 < current ? 'cl-dot cl-dot-done' : 'cl-dot';
      const targetIdx = visible[i];
      if (targetIdx !== undefined) {
        dot.addEventListener('click', () => void this.goToStep(targetIdx));
      }
      dots.append(dot);
    }
    return dots;
  }

  private _button(label: string, className: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  private _tokenEnvironment() {
    return {
      ...(this.options.actions ? { actions: this.options.actions } : {}),
      ...(this.options.icons ? { icons: this.options.icons } : {}),
      warn: (message: string) => this._warn(message),
    };
  }

  private _bindInteractionGuard(): void {
    if (this._settings.allowInteraction && !this._settings.backdrop && this._settings.backdropClick === 'ignore') return;
    const guard = (event: Event) => {
      const node = event.target;
      if (!(node instanceof Node)) return;
      if (this._popover?.contains(node) || this._beaconsRoot?.contains(node)) return;
      const elem = node instanceof Element ? node : node.parentElement;
      if (elem?.closest('.cl-lightbox,[data-cueline-devtools-overlay],cueline-devtools-host')) return;
      if (this._settings.allowInteraction && this._targets.some((target) => target === node || target.contains(node))) return;
      if (!this._settings.allowInteraction || this._settings.backdrop) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      if (event.type === 'click') {
        if (this._settings.backdropClick === 'close') void this.skip();
        else if (this._settings.backdropClick === 'next') void this.next();
      }
    };
    document.addEventListener('pointerdown', guard, true);
    document.addEventListener('click', guard, true);
    this._cleanupStep.push(() => {
      document.removeEventListener('pointerdown', guard, true);
      document.removeEventListener('click', guard, true);
    });
  }

  private _bindScrollLock(): void {
    if (!this._settings.lockScroll) return;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    const prevOverscroll = html.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    const scrollKeys = new Set([' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown']);
    const preventWheel = (event: Event) => {
      if (
        event.target instanceof Node &&
        this._popover?.contains(event.target) &&
        this._popover.scrollHeight > this._popover.clientHeight
      ) {
        return;
      }
      event.preventDefault();
    };
    const preventKeyScroll = (event: KeyboardEvent) => {
      if (!scrollKeys.has(event.key)) return;
      if (editable(document.activeElement)) return;
      if (event.key === ' ' && document.activeElement instanceof HTMLButtonElement) return;
      event.preventDefault();
    };
    window.addEventListener('wheel', preventWheel, { passive: false, capture: true });
    window.addEventListener('touchmove', preventWheel, { passive: false, capture: true });
    window.addEventListener('keydown', preventKeyScroll, { capture: true });
    this._cleanupStep.push(() => {
      html.style.overflow = prevOverflow;
      html.style.overscrollBehavior = prevOverscroll;
      window.removeEventListener('wheel', preventWheel, true);
      window.removeEventListener('touchmove', preventWheel, true);
      window.removeEventListener('keydown', preventKeyScroll, true);
    });
  }

  private _trackGeometry(): void {
    const schedule = () => {
      cancelAnimationFrame(this._frame);
      this._frame = requestAnimationFrame(() => this._updateGeometry());
    };
    if (typeof ResizeObserver !== 'undefined') {
      const resize = new ResizeObserver(schedule);
      for (const target of this._targets) resize.observe(target);
      if (this._popover) resize.observe(this._popover);
      this._cleanupStep.push(() => resize.disconnect());
    }
    const mutation = new MutationObserver((records) => {
      const popover = this._popover;
      const overlay = this._overlay?.root;
      const beacons = this._beaconsRoot;
      const engineMutation = (target: Node) =>
        Boolean(popover?.contains(target) || overlay?.contains(target) || beacons?.contains(target));
      if (records.every((record) => engineMutation(record.target))) return;
      schedule();
    });
    mutation.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    this._cleanupStep.push(() => {
      mutation.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      cancelAnimationFrame(this._frame);
    });
  }

  private _measureTargets(): Rect[] {
    return this._targets.map((target, index) => {
      const bounds = target.getBoundingClientRect();
      const config = this._targetConfigs[index];
      const padding = config?.padding ?? this._settings.padding;
      const radius = config?.radius ?? this._settings.radius;
      return {
        x: bounds.x - padding,
        y: bounds.y - padding,
        width: bounds.width + padding * 2,
        height: bounds.height + padding * 2,
        radius: radius === 'auto' ? Number.parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0 : radius,
      } satisfies Rect;
    });
  }

  private _updateGeometry(): void {
    if (!this._popover || !this._active) return;
    this._popover.style.maxHeight = '';
    const rects = this._measureTargets();
    this._overlay?.render(rects);
    const width = this._popover.offsetWidth || 360;
    const height = this._popover.offsetHeight || 180;
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    if (this._dragPosition) {
      const x = Math.max(4, Math.min(viewport.width - width - 4, this._dragPosition.x));
      const y = Math.max(4, Math.min(viewport.height - height - 4, this._dragPosition.y));
      this._popover.classList.remove('cl-docked');
      this._popover.style.left = `${x}px`;
      this._popover.style.top = `${y}px`;
      this._popover.dataset.placement = 'dragged';
      delete this._popover.dataset.dockSide;
      return;
    }
    if (this._settings.floating) {
      const slot = this._settings.floatingPosition ?? 'top-right';
      const x = slot.endsWith('left') ? 12 : slot.endsWith('right') ? viewport.width - width - 12 : (viewport.width - width) / 2;
      const y = slot.startsWith('top') ? 12 : slot.startsWith('bottom') ? viewport.height - height - 12 : (viewport.height - height) / 2;
      this._popover.classList.remove('cl-docked');
      this._popover.dataset.floating = 'true';
      this._popover.style.left = `${x}px`;
      this._popover.style.top = `${y}px`;
      this._popover.dataset.placement = 'fixed';
      delete this._popover.dataset.dockSide;
      return;
    }
    delete this._popover.dataset.floating;
    const primaryIndex = Math.max(0, this._targetConfigs.findIndex((target) => target.primary));
    const position = findPopoverPosition({
      targets: rects,
      primaryIndex,
      viewport,
      popover: { width, height },
      placement: this._settings.placement,
      overlap: this._settings.overlap,
      previous: { x: Number.parseFloat(this._popover.style.left) || 0, y: Number.parseFloat(this._popover.style.top) || 0 },
    });
    if (position.docked) {
      const side = dockSide(rects, viewport);
      this._popover.dataset.dockSide = side ?? 'bottom';
      if (side) position.y = side === 'top' ? 12 : viewport.height - height - 12;
    } else {
      delete this._popover.dataset.dockSide;
    }
    this._popover.style.maxHeight = '';
    this._popover.classList.toggle('cl-docked', position.docked);
    this._popover.style.left = `${position.x}px`;
    this._popover.style.top = `${position.y}px`;
    this._popover.dataset.placement = position.placement;
  }

  private _bindKeyboard(): void {
    const listener = (event: KeyboardEvent) => {
      if ((this.options.keyboard ?? this._bundleDefaults.keyboard ?? true) === false) return;
      if (event.key === 'Escape') {
        if ((this.options.closeOnEscape ?? this._bundleDefaults.closeOnEscape ?? true) === false) return;
        event.preventDefault();
        if (this._active?.mode === 'beacons' && this._popover) this._closeBeaconPopover();
        else void this.skip();
      } else if (this._transitioning) {
        if (event.key === 'Tab' || event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
        }
      } else if (!editable(document.activeElement) && event.key === 'ArrowRight' && this._popover) {
        void this.next();
      } else if (!editable(document.activeElement) && event.key === 'ArrowLeft' && this._popover) {
        void this.previous();
      } else if (event.key === 'Tab' && this._settings.backdrop && !this._settings.allowInteraction && this._popover) {
        const focusable = Array.from(this._popover.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'));
        if (!focusable.length) {
          event.preventDefault();
          this._popover.focus();
        } else if (event.shiftKey && (document.activeElement === focusable[0] || document.activeElement === this._popover)) {
          event.preventDefault();
          focusable.at(-1)?.focus();
        } else if (!event.shiftKey && (document.activeElement === this._popover || document.activeElement === focusable.at(-1))) {
          event.preventDefault();
          focusable[0]?.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    this._keyboardCleanup = () => document.removeEventListener('keydown', listener);
  }

  private _resolveTheme(tour?: TourConfig): 'light' | 'dark' {
    const configured = tour?.theme ?? this.options.theme ?? this._bundleDefaults.theme;
    if (configured && configured !== 'auto') return configured;
    const root = document.documentElement;
    const marker = `${root.dataset.theme ?? ''} ${root.className}`;
    if (/dark/i.test(marker)) return 'dark';
    if (/light/i.test(marker)) return 'light';
    const styles = [getComputedStyle(document.body), getComputedStyle(document.documentElement)];
    for (const style of styles) {
      if (style.colorScheme === 'dark') return 'dark';
      if (style.colorScheme === 'light') return 'light';
    }
    for (const style of styles) {
      const channels = style.backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1]?.split(',').map(Number);
      if (!channels || channels.length < 3 || channels.some(Number.isNaN)) continue;
      if ((channels[3] ?? 1) === 0) continue;
      const luminance = (0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!) / 255;
      return luminance < 0.5 ? 'dark' : 'light';
    }
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  setLocale(locale: 'en' | 'ru'): void {
    if (this._locale === locale) return;
    this._locale = locale;
    if (this._active && this._index >= 0) void this._show(this._index, false, 1);
    else if (this._active?.mode === 'beacons') this._updateBeacons();
    this._emit({ type: 'change', tourId: this._active?.id ?? null });
  }

  setContext(context: Partial<CuelineContext>): void {
    const next = { ...this._context };
    for (const [key, value] of Object.entries(context)) {
      if (value !== undefined) next[key] = value;
    }
    this._context = next;
    if (this._active?.mode === 'beacons') this._updateBeacons();
    this._emit({ type: 'change', tourId: this._active?.id ?? null });
  }

  getContext(): CuelineContext {
    return { ...this._context };
  }

  getState(): CuelineState {
    const visible = this._visibleEligibleIndices();
    const pos = this._index >= 0 ? visible.indexOf(this._index) : -1;
    return {
      activeTourId: this._active?.id ?? null,
      mode: this._active?.mode ?? null,
      stepIndex: this._index,
      activeStepNumber: pos >= 0 ? pos + 1 : this._index >= 0 ? this._index + 1 : 0,
      eligibleStepsCount: visible.length,
      isRunning: Boolean(this._active),
      isPreview: this._previewing,
    };
  }

  getRegisteredTours(): TourConfig[] {
    return [...this._tours.values()];
  }

  async getProgress(tourId: string): Promise<TourProgress | null> {
    return await this._storage.get(tourId);
  }

  async resetProgress(tourId?: string): Promise<void> {
    if (tourId) {
      await this._storage.remove(tourId);
    } else {
      for (const id of this._tours.keys()) await this._storage.remove(id);
    }
    if (this._active && (!tourId || this._active.id === tourId)) {
      this._progress = { completedVersion: 0, seenStepIds: [] };
      this._updateBeacons();
    }
    this._emit({ type: 'change', tourId: tourId ?? null });
  }

  notifyRouteChange(path: string): void {
    if (this._active && !matchesRoute(this._active.route, path)) this.stop();
  }

  setStudioActive(active: boolean): void {
    this._studioActive = active;
    if (active && this._active && !this._previewing) this.stop();
  }

  isStudioActive(): boolean {
    return this._studioActive;
  }

  on(listener: (event: CuelineEvent) => void): () => void {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  private _emit(event: CuelineEvent): void {
    for (const listener of this._listeners) listener(event);
  }

  private _report(error: Error): void {
    this.options.onError?.(error);
    this._emit({ type: 'error', tourId: this._active?.id ?? null, error });
  }

  private _warn(message: string): void {
    if (this.options.debug) console.warn(`[cueline] ${message}`);
  }

  private _clearStep(): void {
    for (const cleanup of this._cleanupStep) cleanup();
    this._cleanupStep = [];
    this._popover?.remove();
    this._popover = null;
    this._targets = [];
    this._targetConfigs = [];
  }

  destroy(): void {
    this.stop();
    this._bridgeCleanup?.();
    this._bridgeCleanup = null;
    this._listeners.clear();
    this._tours.clear();
    this._studioActive = false;
    this._destroyed = true;
  }
}

export const createCueline = (options: CuelineOptions = {}): Cueline => new CuelineEngine(options);
