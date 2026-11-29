import type { StepDefaults, TourConfig, TourLabels, TourStep, TourTarget } from '@cueline/schema';
import { getViewport, isStepEligible, matchesRoute } from './conditions';
import { dockSide, findPopoverPosition } from './geometry';
import type { Rect } from './geometry';
import { animationDurations, SpotlightOverlay } from './overlay';
import { createLocalStorageAdapter } from './storage';
import { appendInline, isSafeLink, renderRichText } from './tokens';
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
  backdropClick: 'ignore',
  missingTarget: 'skip',
  waitForTargetMs: 0,
  allowInteraction: false,
  overlap: 'avoid',
  draggable: false,
  floating: false,
  floatingPosition: 'top-right',
};

const dictionaries: Record<'en' | 'ru', Required<TourLabels>> = {
  en: { next: 'Next', prev: 'Back', skip: 'Skip tour', done: 'Done' },
  ru: { next: 'Далее', prev: 'Назад', skip: 'Пропустить', done: 'Готово' },
};

const announcements: Record<'en' | 'ru', (step: number, total: number, title: string) => string> = {
  en: (step, total, title) => `Step ${step} of ${total}: ${title}`,
  ru: (step, total, title) => `Шаг ${step} из ${total}: ${title}`,
};

const editable = (element: Element | null) =>
  element?.matches('input, textarea, select, [contenteditable="true"]') ?? false;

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
  readonly options: CuelineOptions;
  private readonly _tours = new Map<string, TourConfig>();
  private readonly _listeners = new Set<(event: CuelineEvent) => void>();
  private readonly _storage: NonNullable<CuelineOptions['storage']>;
  private _context: CuelineContext;
  private _active: TourConfig | null = null;
  private _index = -1;
  private _onlyNewSince = 0;
  private _overlay: SpotlightOverlay | null = null;
  private _popover: HTMLElement | null = null;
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
  private _keyboardCleanup: (() => void) | null = null;
  private _bridgeCleanup: (() => void) | null = null;
  private _destroyed = false;

  constructor(options: CuelineOptions = {}) {
    this.options = options;
    this._locale = options.locale;
    this._context = { ...options.context };
    this._storage = options.storage ?? createLocalStorageAdapter();
    if (options.devtools && typeof window !== 'undefined') {
      void import('./devtools').then(({ installCuelineBridge }) => {
        if (!this._destroyed) this._bridgeCleanup = installCuelineBridge(this);
      });
    }
  }

  register(config: TourConfig | TourConfig[]): () => void {
    const configs = Array.isArray(config) ? config : [config];
    for (const tour of configs) this._tours.set(tour.id, tour);
    return () => {
      for (const tour of configs) this._tours.delete(tour.id);
    };
  }

  async start(tourId: string, options: StartOptions = {}): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const tour = this._tours.get(tourId);
    if (!tour) {
      this.report(new Error(`Tour "${tourId}" is not registered.`));
      return false;
    }
    if (!matchesRoute(tour.route, location.pathname)) return false;
    if (tour.mode !== 'tour') {
      this.report(new Error(`Mode "${tour.mode}" is reserved for a future release.`));
      return false;
    }
    this._progress = await this._storage.get(tourId) ?? { completedVersion: 0, seenStepIds: [] };
    this._onlyNewSince = options.onlyNew ? this._progress.completedVersion : 0;
    if (options.onlyNew && this._progress.completedVersion >= tour.version) return false;
    return this.begin(tour, options.stepIndex ?? 0, false);
  }

  async preview(config: TourConfig, stepIndex = 0): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    this._onlyNewSince = 0;
    this._progress = { completedVersion: 0, seenStepIds: [] };
    return this.begin(config, stepIndex, true);
  }

  private async begin(tour: TourConfig, stepIndex: number, previewing: boolean): Promise<boolean> {
    this.stop();
    this._destroyed = false;
    this._previewing = previewing;
    this._active = tour;
    this._index = -1;
    this._run++;
    this._previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.emit({ type: 'start', tourId: tour.id });
    this.bindKeyboard();
    await this.show(stepIndex);
    return this._active?.id === tour.id;
  }

  async next(): Promise<void> {
    if (!this._active) return;
    const next = this.findEligible(this._index + 1, 1);
    if (next < 0) await this.complete();
    else await this.show(next);
  }

  async previous(): Promise<void> {
    if (!this._active) return;
    const previous = this.findEligible(this._index - 1, -1);
    if (previous >= 0) await this.show(previous);
  }

  async goToStep(stepIndex: number): Promise<void> {
    if (!this._active || !Number.isInteger(stepIndex)) return;
    await this.show(Math.max(0, Math.min(stepIndex, this._active.steps.length - 1)));
  }

  async skip(): Promise<void> {
    if (!this._active) return;
    if (!this._previewing) {
      this._progress = { ...this._progress, dismissedAt: Date.now() };
      await this._storage.set(this._active.id, this._progress);
    }
    this.finish('skip');
  }

  stop(): void {
    if (!this._active) return;
    const tourId = this._active.id;
    this.finish('stop');
  }

  private async complete(): Promise<void> {
    if (!this._active) return;
    const tour = this._active;
    if (!this._previewing) {
      this._progress = { ...this._progress, completedVersion: Math.max(this._progress.completedVersion, tour.version) };
      await this._storage.set(tour.id, this._progress);
    }
    this.finish('complete');
  }

  private finish(type: 'complete' | 'skip' | 'stop'): void {
    const tourId = this._active?.id;
    if (!tourId) return;
    this._run++;
    this.clearStep();
    this._overlay?.destroy();
    this._overlay = null;
    this._liveRegion?.remove();
    this._liveRegion = null;
    this._keyboardCleanup?.();
    this._keyboardCleanup = null;
    this._active = null;
    this._index = -1;
    this._previewing = false;
    this._transitioning = false;
    if (this._previousFocus?.isConnected) this._previousFocus.focus();
    this._previousFocus = null;
    this.emit({ type, tourId });
  }

  private findEligible(start: number, direction: 1 | -1): number {
    if (!this._active) return -1;
    const viewport = getViewport(window.innerWidth);
    for (let index = start; index >= 0 && index < this._active.steps.length; index += direction) {
      if (isStepEligible(this._active.steps[index]!, this._context, viewport, this._onlyNewSince)) return index;
    }
    return -1;
  }

  private async show(requestedIndex: number, animate = true): Promise<void> {
    const tour = this._active;
    if (!tour) return;
    const index = this.findEligible(requestedIndex, 1);
    if (index < 0) {
      await this.complete();
      return;
    }
    const run = ++this._run;
    const step = tour.steps[index]!;
    this._settings = {
      ...libraryDefaults,
      ...this.options.defaults,
      ...tour.defaults,
      ...Object.fromEntries(Object.entries(step).filter(([key]) => key in libraryDefaults)),
    } as Required<StepDefaults>;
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
    this.clearStep();
    this._index = index;
    const configs: TourTarget[] = step.targets ?? (step.target ? [{ selector: step.target, primary: true }] : []);
    const targets = await this.resolveTargets(configs, this._settings.waitForTargetMs);
    if (run !== this._run || !this._active) return;
    if (configs.length && !targets) {
      this.warn(`Step "${step.id}" has a missing target.`);
      if (this._settings.missingTarget === 'skip') {
        await this.show(index + 1);
        return;
      }
      if (this._settings.missingTarget === 'error') {
        this.report(new Error(`Tour "${tour.id}", step "${step.id}": target not found.`));
        this.stop();
        return;
      }
    }
    this._targets = targets ?? [];
    this._targetConfigs = targets ? configs : [];
    const primaryIndex = Math.max(0, this._targetConfigs.findIndex((target) => target.primary));
    const primary = this._targets[primaryIndex];
    if (!this._overlay) {
      this._overlay = new SpotlightOverlay(this.options.zIndex ?? 9990, this._settings.allowInteraction, () => {
        if (this._settings.backdropClick === 'close') void this.skip();
      });
    }
    this._overlay.root.style.pointerEvents = this._settings.allowInteraction ? 'none' : 'auto';
    await this.runVisualTransition(primary, this._settings.animation, animateSequence, run);
    if (run !== this._run || !this._active) return;
    const title = this.renderPopover(step, index, true);
    this._transitioning = animateSequence && Boolean(this._popover);
    this.bindInteractionGuard();
    await this.fitPopover(run, animateSequence);
    if (run !== this._run || !this._active) return;
    this.trackGeometry();
    this.updateGeometry();
    if (!this._previewing) {
      this._progress = { ...this._progress, seenStepIds: [...new Set([...this._progress.seenStepIds, step.id])] };
      await this._storage.set(tour.id, this._progress);
    }
    if (this._popover) {
      if (animateSequence) {
        await this.nextFrame();
        if (run !== this._run || !this._active || !this._popover) return;
      } else {
        this._popover.classList.add('cl-instant');
      }
      this._popover.classList.remove('cl-awaiting-reveal');
      this._popover.focus({ preventScroll: true });
    }
    this._transitioning = false;
    this.announce(tour, index, title);
    this.emit({ type: 'step', tourId: tour.id, step, stepIndex: index });
  }

  private async runVisualTransition(
    primary: Element | undefined,
    animation: 'morph' | 'fade' | 'none',
    animated: boolean,
    run: number,
  ): Promise<void> {
    const overlay = this._overlay;
    if (!overlay) return;
    if (!animated) {
      if (primary) {
        primary.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
        const delta = this.targetFitDelta();
        if (delta) window.scrollBy({ top: delta, behavior: 'auto' });
      }
      overlay.render(this.measureTargets());
      return;
    }
    const from = overlay.getRects();
    const started = performance.now();
    const duration = !animated
      ? 0
      : animation === 'fade'
        ? animationDurations.fade
        : animation === 'morph' ? animationDurations.morph : 0;
    let scrollDone = true;
    let scrolling: Promise<void> = Promise.resolve();
    if (primary) {
      if (animated) {
        scrollDone = false;
        scrolling = this.scrollAndWait(primary, run).then(() => {
          scrollDone = true;
        });
      } else {
        primary.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
      }
    }
    const fading = animation === 'fade' && animated ? overlay.fadeIn() : Promise.resolve();
    await new Promise<void>((resolve) => {
      const tick = () => {
        if (run !== this._run) {
          resolve();
          return;
        }
        const progress = duration ? Math.min(1, (performance.now() - started) / duration) : 1;
        const eased = easeOut(progress);
        const current = this.measureTargets();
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

  private watchScroll(run: number): Promise<void> {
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

  private async scrollAndWait(primary: Element, run: number): Promise<void> {
    const first = this.watchScroll(run);
    primary.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    await first;
    if (run !== this._run) return;
    const delta = this.targetFitDelta();
    if (!delta) return;
    const second = this.watchScroll(run);
    window.scrollBy({ top: delta, behavior: 'smooth' });
    await second;
  }

  private targetFitDelta(): number {
    const rects = this.measureTargets();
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

  private followScroll(scrolling: Promise<void>, run: number): Promise<void> {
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
        this._overlay?.render(this.measureTargets());
        if (done) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  private fitScrollDelta(rects: Rect[], naturalHeight: number): number {
    if (!rects.length) return 0;
    const placement = this._settings.placement;
    if (placement === 'left' || placement === 'right' || placement === 'center') return 0;
    const viewport = window.innerHeight;
    const margin = 12;
    const top = Math.min(...rects.map((rect) => rect.y));
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
    // Anchor visibility has priority: never scroll it partially off screen.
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

  private async fitPopover(run: number, animated: boolean): Promise<void> {
    if (!this._popover || this._settings.floating || this._settings.overlap === 'allow') return;
    this._popover.style.maxHeight = '';
    const naturalHeight = this._popover.offsetHeight || 180;
    const delta = this.fitScrollDelta(this.measureTargets(), naturalHeight);
    if (!delta) return;
    if (!animated) {
      window.scrollBy({ top: delta, behavior: 'auto' });
      this._overlay?.render(this.measureTargets());
      return;
    }
    const scrolling = this.watchScroll(run);
    window.scrollBy({ top: delta, behavior: 'smooth' });
    await this.followScroll(scrolling, run);
  }

  private nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  private async resolveTargets(configs: TourTarget[], wait: number): Promise<Element[] | null> {
    const query = () => {
      try {
        const elements = configs.map((config) => document.querySelector(config.selector));
        return elements.every((element): element is Element => Boolean(element)) ? elements : null;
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
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }

  private localeFor(tour?: TourConfig): 'en' | 'ru' {
    return this._locale ?? tour?.locale ?? 'en';
  }

  private labels(tour: TourConfig): Required<TourLabels> {
    return { ...dictionaries[this.localeFor(tour)], ...this.options.labels, ...tour.labels };
  }

  private renderPopover(step: TourStep, index: number, hidden: boolean): string {
    const tour = this._active!;
    const title = this.options.resolveText?.(step.title) ?? step.title;
    const body = this.options.resolveText?.(step.body) ?? step.body;
    const labels = this.labels(tour);
    const locale = this.localeFor(tour);
    let popover: HTMLElement | null | void;
    if (this.options.renderPopover) {
      popover = this.options.renderPopover({
        step, stepIndex: index, totalSteps: tour.steps.length, title, body, labels,
        next: () => void this.next(), previous: () => void this.previous(), skip: () => void this.skip(),
      });
    } else {
      popover = this.defaultPopover(step, title, body, labels, index);
    }
    if (!popover) return title;
    this._popover = popover;
    popover.classList.add('cl-popover');
    popover.dataset.theme = this.resolveTheme();
    popover.lang = locale;
    popover.style.zIndex = String((this.options.zIndex ?? 9990) + 1);
    popover.tabIndex = -1;
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-modal', String(!this._settings.allowInteraction));
    if (hidden) popover.classList.add('cl-awaiting-reveal');
    document.body.append(popover);
    if (this._settings.draggable) this.bindDrag(popover);
    if (!hidden) popover.focus({ preventScroll: true });
    return title;
  }

  private bindDrag(popover: HTMLElement): void {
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

  private announce(tour: TourConfig, index: number, title: string): void {
    if (!this._liveRegion) {
      this._liveRegion = document.createElement('div');
      this._liveRegion.className = 'cl-sr-only';
      this._liveRegion.setAttribute('aria-live', 'polite');
      this._liveRegion.setAttribute('aria-atomic', 'true');
      document.body.append(this._liveRegion);
    }
    this._liveRegion.lang = this.localeFor(tour);
    this._liveRegion.textContent = announcements[this.localeFor(tour)](index + 1, tour.steps.length, title);
  }

  private defaultPopover(
    step: TourStep,
    title: string,
    body: string,
    labels: Required<TourLabels>,
    index: number,
  ): HTMLElement {
    const popover = document.createElement('section');
    const id = `cl-popover-${++popoverId}`;
    const counter = document.createElement('span');
    counter.className = 'cl-counter';
    counter.textContent = `${index + 1} / ${this._active!.steps.length}`;
    popover.append(counter);
    if (title) {
      const heading = document.createElement('h2');
      heading.id = `${id}-title`;
      heading.className = 'cl-title';
      appendInline(heading, title, this.tokenEnvironment());
      popover.setAttribute('aria-labelledby', heading.id);
      popover.append(heading);
    }
    if (body) {
      const content = document.createElement('div');
      content.id = `${id}-body`;
      content.className = 'cl-body';
      renderRichText(content, body, this.tokenEnvironment());
      popover.setAttribute('aria-describedby', content.id);
      popover.append(content);
    }
    if (step.media && isSafeLink(step.media.src) && !step.media.src.startsWith('#') && !step.media.src.startsWith('action:')) {
      const media = document.createElement(step.media.type === 'video' ? 'video' : 'img');
      media.className = 'cl-media';
      media.src = step.media.src;
      if (step.media.aspectRatio) media.style.aspectRatio = step.media.aspectRatio;
      if (media instanceof HTMLImageElement) {
        media.alt = step.media.alt ? (this.options.resolveText?.(step.media.alt) ?? step.media.alt) : '';
      } else {
        media.controls = step.media.controls ?? true;
      }
      popover.append(media);
    }
    const controls = document.createElement('div');
    controls.className = 'cl-controls';
    const skip = this.button(labels.skip, 'cl-skip', () => void this.skip());
    const previous = this.button(labels.prev, 'cl-secondary', () => void this.previous());
    previous.disabled = this.findEligible(index - 1, -1) < 0;
    const isLast = this.findEligible(index + 1, 1) < 0;
    const next = this.button(isLast ? labels.done : labels.next, 'cl-next', () => void this.next());
    controls.append(skip, previous, next);
    popover.append(controls);
    return popover;
  }

  private button(label: string, className: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  private tokenEnvironment() {
    return {
      ...(this.options.actions ? { actions: this.options.actions } : {}),
      ...(this.options.icons ? { icons: this.options.icons } : {}),
      warn: (message: string) => this.warn(message),
    };
  }

  private bindInteractionGuard(): void {
    if (!this._settings.allowInteraction) return;
    const guard = (event: Event) => {
      const node = event.target;
      if (!(node instanceof Node)) return;
      if (this._popover?.contains(node)) return;
      if (this._targets.some((target) => target === node || target.contains(node))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'pointerdown' && this._settings.backdropClick === 'close') void this.skip();
    };
    document.addEventListener('pointerdown', guard, true);
    document.addEventListener('click', guard, true);
    this._cleanupStep.push(() => {
      document.removeEventListener('pointerdown', guard, true);
      document.removeEventListener('click', guard, true);
    });
  }

  private trackGeometry(): void {
    const schedule = () => {
      cancelAnimationFrame(this._frame);
      this._frame = requestAnimationFrame(() => this.updateGeometry());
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
      const engineMutation = (target: Node) =>
        Boolean(popover?.contains(target) || overlay?.contains(target));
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

  private measureTargets(): Rect[] {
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

  private updateGeometry(): void {
    if (!this._popover || !this._active) return;
    this._popover.style.maxHeight = '';
    const rects = this.measureTargets();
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

  private bindKeyboard(): void {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void this.skip();
      } else if (this._transitioning) {
        if (event.key === 'Tab' || event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
        }
      } else if (!editable(document.activeElement) && event.key === 'ArrowRight') {
        void this.next();
      } else if (!editable(document.activeElement) && event.key === 'ArrowLeft') {
        void this.previous();
      } else if (event.key === 'Tab' && !this._settings.allowInteraction && this._popover) {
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

  private resolveTheme(): 'light' | 'dark' {
    if (this.options.theme && this.options.theme !== 'auto') return this.options.theme;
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
    if (this._active && this._index >= 0) void this.show(this._index, false);
  }

  setContext(context: Partial<CuelineContext>): void {
    const next = { ...this._context };
    for (const [key, value] of Object.entries(context)) {
      if (value !== undefined) next[key] = value;
    }
    this._context = next;
  }

  getContext(): CuelineContext {
    return { ...this._context };
  }

  getState(): CuelineState {
    return { activeTourId: this._active?.id ?? null, stepIndex: this._index, isRunning: Boolean(this._active) };
  }

  getRegisteredTours(): TourConfig[] {
    return [...this._tours.values()];
  }

  notifyRouteChange(path: string): void {
    if (this._active && !matchesRoute(this._active.route, path)) this.stop();
  }

  on(listener: (event: CuelineEvent) => void): () => void {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  private emit(event: CuelineEvent): void {
    for (const listener of this._listeners) listener(event);
  }

  private report(error: Error): void {
    this.options.onError?.(error);
    this.emit({ type: 'error', tourId: this._active?.id ?? null, error });
  }

  private warn(message: string): void {
    if (this.options.debug) console.warn(`[cueline] ${message}`);
  }

  private clearStep(): void {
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
    this._destroyed = true;
  }
}

export const createCueline = (options: CuelineOptions = {}): Cueline => new CuelineEngine(options);
