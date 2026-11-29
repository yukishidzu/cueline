import type { StepDefaults, TourConfig, TourLabels, TourStep, TourTarget } from '@cueline/schema';
import { getViewport, isStepEligible, matchesRoute } from './conditions';
import { findPopoverPosition, fitDockPosition } from './geometry';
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
  private readonly tours = new Map<string, TourConfig>();
  private readonly listeners = new Set<(event: CuelineEvent) => void>();
  private readonly storage: NonNullable<CuelineOptions['storage']>;
  private context: CuelineContext;
  private active: TourConfig | null = null;
  private index = -1;
  private onlyNewSince = 0;
  private overlay: SpotlightOverlay | null = null;
  private popover: HTMLElement | null = null;
  private liveRegion: HTMLElement | null = null;
  private targets: Element[] = [];
  private targetConfigs: TourTarget[] = [];
  private settings: Required<StepDefaults> = libraryDefaults;
  private cleanupStep: Array<() => void> = [];
  private previousFocus: HTMLElement | null = null;
  private progress: TourProgress = { completedVersion: 0, seenStepIds: [] };
  private previewing = false;
  private locale: 'en' | 'ru' | undefined;
  private transitioning = false;
  private run = 0;
  private frame = 0;
  private keyboardCleanup: (() => void) | null = null;
  private bridgeCleanup: (() => void) | null = null;
  private destroyed = false;

  constructor(options: CuelineOptions = {}) {
    this.options = options;
    this.locale = options.locale;
    this.context = { ...options.context };
    this.storage = options.storage ?? createLocalStorageAdapter();
    if (options.devtools && typeof window !== 'undefined') {
      void import('./devtools').then(({ installCuelineBridge }) => {
        if (!this.destroyed) this.bridgeCleanup = installCuelineBridge(this);
      });
    }
  }

  register(config: TourConfig | TourConfig[]): () => void {
    const configs = Array.isArray(config) ? config : [config];
    for (const tour of configs) this.tours.set(tour.id, tour);
    return () => {
      for (const tour of configs) this.tours.delete(tour.id);
    };
  }

  async start(tourId: string, options: StartOptions = {}): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const tour = this.tours.get(tourId);
    if (!tour) {
      this.report(new Error(`Tour "${tourId}" is not registered.`));
      return false;
    }
    if (!matchesRoute(tour.route, location.pathname)) return false;
    if (tour.mode !== 'tour') {
      this.report(new Error(`Mode "${tour.mode}" is reserved for a future release.`));
      return false;
    }
    this.progress = await this.storage.get(tourId) ?? { completedVersion: 0, seenStepIds: [] };
    this.onlyNewSince = options.onlyNew ? this.progress.completedVersion : 0;
    if (options.onlyNew && this.progress.completedVersion >= tour.version) return false;
    return this.begin(tour, options.stepIndex ?? 0, false);
  }

  async preview(config: TourConfig, stepIndex = 0): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    this.onlyNewSince = 0;
    this.progress = { completedVersion: 0, seenStepIds: [] };
    return this.begin(config, stepIndex, true);
  }

  private async begin(tour: TourConfig, stepIndex: number, previewing: boolean): Promise<boolean> {
    this.stop();
    this.destroyed = false;
    this.previewing = previewing;
    this.active = tour;
    this.index = -1;
    this.run++;
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.emit({ type: 'start', tourId: tour.id });
    this.bindKeyboard();
    await this.show(stepIndex);
    return this.active?.id === tour.id;
  }

  async next(): Promise<void> {
    if (!this.active) return;
    const next = this.findEligible(this.index + 1, 1);
    if (next < 0) await this.complete();
    else await this.show(next);
  }

  async previous(): Promise<void> {
    if (!this.active) return;
    const previous = this.findEligible(this.index - 1, -1);
    if (previous >= 0) await this.show(previous);
  }

  async goToStep(stepIndex: number): Promise<void> {
    if (!this.active || !Number.isInteger(stepIndex)) return;
    await this.show(Math.max(0, Math.min(stepIndex, this.active.steps.length - 1)));
  }

  async skip(): Promise<void> {
    if (!this.active) return;
    if (!this.previewing) {
      this.progress = { ...this.progress, dismissedAt: Date.now() };
      await this.storage.set(this.active.id, this.progress);
    }
    this.finish('skip');
  }

  stop(): void {
    if (!this.active) return;
    const tourId = this.active.id;
    this.finish('stop');
  }

  private async complete(): Promise<void> {
    if (!this.active) return;
    const tour = this.active;
    if (!this.previewing) {
      this.progress = { ...this.progress, completedVersion: Math.max(this.progress.completedVersion, tour.version) };
      await this.storage.set(tour.id, this.progress);
    }
    this.finish('complete');
  }

  private finish(type: 'complete' | 'skip' | 'stop'): void {
    const tourId = this.active?.id;
    if (!tourId) return;
    this.run++;
    this.clearStep();
    this.overlay?.destroy();
    this.overlay = null;
    this.liveRegion?.remove();
    this.liveRegion = null;
    this.keyboardCleanup?.();
    this.keyboardCleanup = null;
    this.active = null;
    this.index = -1;
    this.previewing = false;
    this.transitioning = false;
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
    this.emit({ type, tourId });
  }

  private findEligible(start: number, direction: 1 | -1): number {
    if (!this.active) return -1;
    const viewport = getViewport(window.innerWidth);
    for (let index = start; index >= 0 && index < this.active.steps.length; index += direction) {
      if (isStepEligible(this.active.steps[index]!, this.context, viewport, this.onlyNewSince)) return index;
    }
    return -1;
  }

  private async show(requestedIndex: number, animate = true): Promise<void> {
    const tour = this.active;
    if (!tour) return;
    const index = this.findEligible(requestedIndex, 1);
    if (index < 0) {
      await this.complete();
      return;
    }
    const run = ++this.run;
    const step = tour.steps[index]!;
    this.settings = {
      ...libraryDefaults,
      ...this.options.defaults,
      ...tour.defaults,
      ...Object.fromEntries(Object.entries(step).filter(([key]) => key in libraryDefaults)),
    } as Required<StepDefaults>;
    const reduced = reducedMotion();
    const animateSequence = animate && this.settings.animation !== 'none' && !reduced;
    const hadPopover = Boolean(this.popover);
    this.transitioning = animateSequence;
    if (hadPopover && animateSequence && this.popover) {
      this.popover.classList.add('cl-leaving');
      await delay(animationDurations.leave);
      if (run !== this.run || !this.active) return;
    }
    this.clearStep();
    this.index = index;
    const configs: TourTarget[] = step.targets ?? (step.target ? [{ selector: step.target, primary: true }] : []);
    const targets = await this.resolveTargets(configs, this.settings.waitForTargetMs);
    if (run !== this.run || !this.active) return;
    if (configs.length && !targets) {
      this.warn(`Step "${step.id}" has a missing target.`);
      if (this.settings.missingTarget === 'skip') {
        await this.show(index + 1);
        return;
      }
      if (this.settings.missingTarget === 'error') {
        this.report(new Error(`Tour "${tour.id}", step "${step.id}": target not found.`));
        this.stop();
        return;
      }
    }
    this.targets = targets ?? [];
    this.targetConfigs = targets ? configs : [];
    const primaryIndex = Math.max(0, this.targetConfigs.findIndex((target) => target.primary));
    const primary = this.targets[primaryIndex];
    if (!this.overlay) {
      this.overlay = new SpotlightOverlay(this.options.zIndex ?? 9990, this.settings.allowInteraction, () => {
        if (this.settings.backdropClick === 'close') void this.skip();
      });
    }
    this.overlay.root.style.pointerEvents = this.settings.allowInteraction ? 'none' : 'auto';
    await this.runVisualTransition(primary, this.settings.animation, animateSequence, run);
    if (run !== this.run || !this.active) return;
    const title = this.renderPopover(step, index, true);
    this.transitioning = animateSequence && Boolean(this.popover);
    this.bindInteractionGuard();
    await this.fitPopover(run, animateSequence);
    if (run !== this.run || !this.active) return;
    this.trackGeometry();
    this.updateGeometry();
    if (!this.previewing) {
      this.progress = { ...this.progress, seenStepIds: [...new Set([...this.progress.seenStepIds, step.id])] };
      await this.storage.set(tour.id, this.progress);
    }
    if (this.popover) {
      if (animateSequence) {
        await this.nextFrame();
        if (run !== this.run || !this.active || !this.popover) return;
      } else {
        this.popover.classList.add('cl-instant');
      }
      this.popover.classList.remove('cl-awaiting-reveal');
      this.popover.focus({ preventScroll: true });
    }
    this.transitioning = false;
    this.announce(tour, index, title);
    this.emit({ type: 'step', tourId: tour.id, step, stepIndex: index });
  }

  private async runVisualTransition(
    primary: Element | undefined,
    animation: 'morph' | 'fade' | 'none',
    animated: boolean,
    run: number,
  ): Promise<void> {
    const overlay = this.overlay;
    if (!overlay) return;
    if (!animated) {
      if (primary) primary.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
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
        if (run !== this.run) {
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
      let last = performance.now();
      let settled = false;
      let interval = 0;
      let timeout = 0;
      const onScroll = () => {
        last = performance.now();
      };
      const onScrollEnd = () => finish();
      function cleanup() {
        window.clearInterval(interval);
        window.clearTimeout(timeout);
        window.removeEventListener('scroll', onScroll, true);
        document.removeEventListener('scrollend', onScrollEnd, true);
      }
      function finish() {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      }
      interval = window.setInterval(() => {
        if (run !== this.run || performance.now() - last >= 48) finish();
      }, 24);
      timeout = window.setTimeout(finish, animationDurations.scrollMax);
      window.addEventListener('scroll', onScroll, true);
      document.addEventListener('scrollend', onScrollEnd, true);
    });
  }

  private scrollAndWait(primary: Element, run: number): Promise<void> {
    const scrolling = this.watchScroll(run);
    primary.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    return scrolling;
  }

  private followScroll(scrolling: Promise<void>, run: number): Promise<void> {
    let done = false;
    void scrolling.then(() => {
      done = true;
    });
    return new Promise((resolve) => {
      const tick = () => {
        if (run !== this.run) {
          resolve();
          return;
        }
        this.overlay?.render(this.measureTargets());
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
    const placement = this.settings.placement;
    if (placement === 'left' || placement === 'right' || placement === 'center') return 0;
    const viewport = window.innerHeight;
    const top = Math.min(...rects.map((rect) => rect.y));
    const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
    const needed = naturalHeight + 26;
    const maximum = Math.max(0, document.documentElement.scrollHeight - viewport);
    const current = window.scrollY;
    const side = (candidate: 'top' | 'bottom') => {
      const raw = candidate === 'top'
        ? Math.min(0, top - needed)
        : Math.max(0, bottom - (viewport - needed));
      const target = Math.max(0, Math.min(maximum, current + raw));
      const delta = target - current;
      const space = candidate === 'top' ? top - delta : viewport - (bottom - delta);
      return { delta, fits: space >= needed };
    };
    if (placement === 'top' || placement === 'bottom') return side(placement).delta;
    const candidates = [side('top'), side('bottom')];
    const fitting = candidates.filter((candidate) => candidate.fits).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    if (fitting.length) return fitting[0]!.delta;
    return Math.abs(candidates[0]!.delta) <= Math.abs(candidates[1]!.delta) ? candidates[0]!.delta : candidates[1]!.delta;
  }

  private async fitPopover(run: number, animated: boolean): Promise<void> {
    if (!this.popover) return;
    this.popover.style.maxHeight = '';
    const naturalHeight = this.popover.offsetHeight || 180;
    const delta = this.fitScrollDelta(this.measureTargets(), naturalHeight);
    if (!delta) return;
    if (!animated) {
      window.scrollBy({ top: delta, behavior: 'auto' });
      this.overlay?.render(this.measureTargets());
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
    return this.locale ?? tour?.locale ?? 'en';
  }

  private labels(tour: TourConfig): Required<TourLabels> {
    return { ...dictionaries[this.localeFor(tour)], ...this.options.labels, ...tour.labels };
  }

  private renderPopover(step: TourStep, index: number, hidden: boolean): string {
    const tour = this.active!;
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
    this.popover = popover;
    popover.classList.add('cl-popover');
    popover.dataset.theme = this.resolveTheme();
    popover.lang = locale;
    popover.style.zIndex = String((this.options.zIndex ?? 9990) + 1);
    popover.style.setProperty('--cl-reveal-duration', `${animationDurations.reveal}ms`);
    popover.tabIndex = -1;
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-modal', String(!this.settings.allowInteraction));
    if (hidden) popover.classList.add('cl-awaiting-reveal');
    document.body.append(popover);
    if (!hidden) popover.focus({ preventScroll: true });
    return title;
  }

  private announce(tour: TourConfig, index: number, title: string): void {
    if (!this.liveRegion) {
      this.liveRegion = document.createElement('div');
      this.liveRegion.className = 'cl-sr-only';
      this.liveRegion.setAttribute('aria-live', 'polite');
      this.liveRegion.setAttribute('aria-atomic', 'true');
      document.body.append(this.liveRegion);
    }
    this.liveRegion.lang = this.localeFor(tour);
    this.liveRegion.textContent = announcements[this.localeFor(tour)](index + 1, tour.steps.length, title);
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
    counter.textContent = `${index + 1} / ${this.active!.steps.length}`;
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
    if (!this.settings.allowInteraction) return;
    const guard = (event: Event) => {
      const node = event.target;
      if (!(node instanceof Node)) return;
      if (this.popover?.contains(node)) return;
      if (this.targets.some((target) => target === node || target.contains(node))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'pointerdown' && this.settings.backdropClick === 'close') void this.skip();
    };
    document.addEventListener('pointerdown', guard, true);
    document.addEventListener('click', guard, true);
    this.cleanupStep.push(() => {
      document.removeEventListener('pointerdown', guard, true);
      document.removeEventListener('click', guard, true);
    });
  }

  private trackGeometry(): void {
    const schedule = () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.updateGeometry());
    };
    if (typeof ResizeObserver !== 'undefined') {
      const resize = new ResizeObserver(schedule);
      for (const target of this.targets) resize.observe(target);
      if (this.popover) resize.observe(this.popover);
      this.cleanupStep.push(() => resize.disconnect());
    }
    const mutation = new MutationObserver((records) => {
      const popover = this.popover;
      const overlay = this.overlay?.root;
      const engineMutation = (target: Node) =>
        Boolean(popover?.contains(target) || overlay?.contains(target));
      if (records.every((record) => engineMutation(record.target))) return;
      schedule();
    });
    mutation.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    this.cleanupStep.push(() => {
      mutation.disconnect();
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      cancelAnimationFrame(this.frame);
    });
  }

  private measureTargets(): Rect[] {
    return this.targets.map((target, index) => {
      const bounds = target.getBoundingClientRect();
      const config = this.targetConfigs[index];
      const padding = config?.padding ?? this.settings.padding;
      const radius = config?.radius ?? this.settings.radius;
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
    if (!this.popover || !this.active) return;
    this.popover.style.maxHeight = '';
    const rects = this.measureTargets();
    this.overlay?.render(rects);
    const primaryIndex = Math.max(0, this.targetConfigs.findIndex((target) => target.primary));
    const position = findPopoverPosition({
      targets: rects,
      primaryIndex,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      popover: { width: this.popover.offsetWidth || 360, height: this.popover.offsetHeight || 180 },
      placement: this.settings.placement,
      previous: { x: Number.parseFloat(this.popover.style.left) || 0, y: Number.parseFloat(this.popover.style.top) || 0 },
    });
    if (position.docked) {
      const naturalHeight = this.popover.offsetHeight || 180;
      const fit = fitDockPosition(rects, { width: window.innerWidth, height: window.innerHeight }, naturalHeight);
      if (fit) {
        this.popover.style.maxHeight = fit.height < naturalHeight ? `${fit.height}px` : '';
        this.popover.dataset.dockSide = fit.side;
        position.y = fit.y;
      } else {
        this.popover.style.maxHeight = '';
        this.popover.dataset.dockSide = 'bottom';
      }
    } else {
      this.popover.style.maxHeight = '';
      delete this.popover.dataset.dockSide;
    }
    this.popover.classList.toggle('cl-docked', position.docked);
    this.popover.style.left = `${position.x}px`;
    this.popover.style.top = `${position.y}px`;
    this.popover.dataset.placement = position.placement;
  }

  private bindKeyboard(): void {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        void this.skip();
      } else if (this.transitioning) {
        if (event.key === 'Tab' || event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
        }
      } else if (!editable(document.activeElement) && event.key === 'ArrowRight') {
        void this.next();
      } else if (!editable(document.activeElement) && event.key === 'ArrowLeft') {
        void this.previous();
      } else if (event.key === 'Tab' && !this.settings.allowInteraction && this.popover) {
        const focusable = Array.from(this.popover.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'));
        if (!focusable.length) {
          event.preventDefault();
          this.popover.focus();
        } else if (event.shiftKey && (document.activeElement === focusable[0] || document.activeElement === this.popover)) {
          event.preventDefault();
          focusable.at(-1)?.focus();
        } else if (!event.shiftKey && (document.activeElement === this.popover || document.activeElement === focusable.at(-1))) {
          event.preventDefault();
          focusable[0]?.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    this.keyboardCleanup = () => document.removeEventListener('keydown', listener);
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
    if (this.locale === locale) return;
    this.locale = locale;
    if (this.active && this.index >= 0) void this.show(this.index, false);
  }

  setContext(context: Partial<CuelineContext>): void {
    const next = { ...this.context };
    for (const [key, value] of Object.entries(context)) {
      if (value !== undefined) next[key] = value;
    }
    this.context = next;
  }

  getContext(): CuelineContext {
    return { ...this.context };
  }

  getState(): CuelineState {
    return { activeTourId: this.active?.id ?? null, stepIndex: this.index, isRunning: Boolean(this.active) };
  }

  getRegisteredTours(): TourConfig[] {
    return [...this.tours.values()];
  }

  notifyRouteChange(path: string): void {
    if (this.active && !matchesRoute(this.active.route, path)) this.stop();
  }

  on(listener: (event: CuelineEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: CuelineEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  private report(error: Error): void {
    this.options.onError?.(error);
    this.emit({ type: 'error', tourId: this.active?.id ?? null, error });
  }

  private warn(message: string): void {
    if (this.options.debug) console.warn(`[cueline] ${message}`);
  }

  private clearStep(): void {
    for (const cleanup of this.cleanupStep) cleanup();
    this.cleanupStep = [];
    this.popover?.remove();
    this.popover = null;
    this.targets = [];
    this.targetConfigs = [];
  }

  destroy(): void {
    this.stop();
    this.bridgeCleanup?.();
    this.bridgeCleanup = null;
    this.listeners.clear();
    this.tours.clear();
    this.destroyed = true;
  }
}

export const createCueline = (options: CuelineOptions = {}): Cueline => new CuelineEngine(options);
