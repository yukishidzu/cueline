// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TourConfig } from '@cueline/schema';
import { createCueline } from '../src';
import type { TourProgress } from '../src';

beforeEach(() => {
  document.body.replaceChildren();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  Element.prototype.scrollIntoView = vi.fn();
});

const target = (id: string) => {
  const node = document.createElement('button');
  node.id = id;
  node.textContent = id;
  document.body.append(node);
  return node;
};

const tour = (overrides: Partial<TourConfig> = {}): TourConfig => ({
  id: 'welcome',
  version: 1,
  mode: 'tour',
  defaults: { animation: 'none' },
  steps: [
    { id: 'one', target: '#one', title: 'First', body: 'First body' },
    { id: 'two', target: '#two', title: 'Second', body: 'Second body' },
  ],
  ...overrides,
});

describe('Cueline engine', () => {
  it('runs, navigates, and completes an accessible tour', async () => {
    target('one');
    target('two');
    const storage = new Map<string, TourProgress>();
    const cueline = createCueline({
      storage: {
        get: (id) => storage.get(id) ?? null,
        set: (id, progress) => void storage.set(id, progress),
        remove: (id) => void storage.delete(id),
      },
    });
    cueline.register(tour());
    expect(await cueline.start('welcome')).toBe(true);
    expect(cueline.getState()).toMatchObject({ activeTourId: 'welcome', stepIndex: 0, isRunning: true });
    expect(document.querySelector('.cl-popover')?.getAttribute('role')).toBe('dialog');
    expect(document.querySelector('.cl-popover')?.getAttribute('aria-modal')).toBe('true');
    await cueline.next();
    expect(cueline.getState().stepIndex).toBe(1);
    await cueline.next();
    expect(cueline.getState().isRunning).toBe(false);
    expect(storage.get('welcome')?.completedVersion).toBe(1);
    expect(document.querySelector('.cl-root')).toBeNull();
    cueline.destroy();
  });

  it('shows only steps added since the completed version with onlyNew', async () => {
    target('one');
    target('two');
    const progress: TourProgress = { completedVersion: 1, seenStepIds: ['one'] };
    const cueline = createCueline({ storage: { get: () => progress, set: vi.fn(), remove: vi.fn() } });
    cueline.register(tour({
      version: 2,
      steps: [
        { id: 'one', since: 1, target: '#one', title: 'Old', body: '' },
        { id: 'two', since: 2, target: '#two', title: 'New', body: '' },
      ],
    }));
    await cueline.start('welcome', { onlyNew: true });
    expect(cueline.getState().stepIndex).toBe(1);
    expect(document.querySelector('.cl-title')?.textContent).toBe('New');
    cueline.destroy();
  });

  it('skips missing targets and evaluates application conditions', async () => {
    target('two');
    const cueline = createCueline({ context: { role: 'member' } });
    cueline.register(tour({
      steps: [
        { id: 'hidden', target: '#two', when: { role: 'admin' }, title: 'Hidden', body: '' },
        { id: 'missing', target: '#missing', title: 'Missing', body: '' },
        { id: 'two', target: '#two', title: 'Visible', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(2);
    expect(document.querySelector('.cl-title')?.textContent).toBe('Visible');
    cueline.destroy();
  });

  it('waits for a target that mounts after the step starts', async () => {
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'late', target: '#late', waitForTargetMs: 500, title: 'Late', body: '' }],
    }));
    const started = cueline.start('welcome');
    await new Promise((resolve) => setTimeout(resolve, 20));
    target('late');
    expect(await started).toBe(true);
    expect(cueline.getState()).toMatchObject({ isRunning: true, stepIndex: 0 });
    expect(document.querySelector('.cl-title')?.textContent).toBe('Late');
    cueline.destroy();
  });

  it('renders safe media with a resolved alt text', async () => {
    target('one');
    const cueline = createCueline({
      resolveText: (value) => value.startsWith('$t:') ? 'Preview alt' : value,
    });
    cueline.register(tour({
      steps: [{
        id: 'media',
        target: '#one',
        title: 'Media',
        body: '',
        media: { type: 'image', src: '/preview.svg', alt: '$t:preview.alt', aspectRatio: '16/9' },
      }],
    }));
    await cueline.start('welcome');
    const image = document.querySelector('.cl-media') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('/preview.svg');
    expect(image.alt).toBe('Preview alt');
    expect(image.style.aspectRatio).toBe('16 / 9');
    cueline.destroy();
  });

  it('renders a centered step when missingTarget is center', async () => {
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'missing', target: '#missing', missingTarget: 'center', title: 'Centered', body: '' }],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().isRunning).toBe(true);
    expect(document.querySelector('.cl-popover')?.getAttribute('data-placement')).toBe('center');
    cueline.destroy();
  });

  it('previews a configuration without touching stored progress', async () => {
    target('one');
    target('two');
    const progress: TourProgress = { completedVersion: 1, seenStepIds: ['one'] };
    const set = vi.fn();
    const cueline = createCueline({ storage: { get: () => progress, set, remove: vi.fn() } });
    expect(await cueline.preview(tour())).toBe(true);
    await cueline.next();
    await cueline.next();
    expect(cueline.getState().isRunning).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(progress).toEqual({ completedVersion: 1, seenStepIds: ['one'] });
    cueline.destroy();
  });

  it('limits interaction to spotlighted elements and the popover when allowInteraction is true', async () => {
    const one = target('one');
    const outside = document.createElement('button');
    document.body.append(outside);
    const insideClick = vi.fn();
    const outsideClick = vi.fn();
    one.addEventListener('click', insideClick);
    outside.addEventListener('click', outsideClick);
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'one', target: '#one', title: '', body: '', allowInteraction: true }],
    }));
    await cueline.start('welcome');
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(outsideClick).not.toHaveBeenCalled();
    one.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(insideClick).toHaveBeenCalled();
    expect(document.querySelector('.cl-popover')?.getAttribute('aria-modal')).toBe('false');
    cueline.destroy();
  });

  it('keeps the popover above a custom overlay z-index', async () => {
    target('one');
    const cueline = createCueline({ zIndex: 20000 });
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    expect((document.querySelector('.cl-popover') as HTMLElement).style.zIndex).toBe('20001');
    expect((document.querySelector('.cl-root') as HTMLElement).style.getPropertyValue('--cl-z-index')).toBe('20000');
    cueline.destroy();
  });

  it('keeps Tab inside the popover when interaction is blocked', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    const popover = document.querySelector('.cl-popover') as HTMLElement;
    expect(document.activeElement).toBe(popover);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement?.className).toBe('cl-skip');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement?.className).toBe('cl-next');
    cueline.destroy();
  });

  it('switches built-in labels and announcements at runtime', async () => {
    target('one');
    target('two');
    const cueline = createCueline({ locale: 'en' });
    cueline.register(tour({
      steps: [
        { id: 'one', target: '#one', title: 'Поле', body: '' },
        { id: 'two', target: '#two', title: 'Второй', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-next')?.textContent).toBe('Next');
    expect(document.querySelector('.cl-popover')?.getAttribute('lang')).toBe('en');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Step 1 of 2: Поле');
    cueline.setLocale('ru');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('.cl-next')?.textContent).toBe('Далее');
    expect(document.querySelector('.cl-skip')?.textContent).toBe('Пропустить');
    expect(document.querySelector('.cl-popover')?.getAttribute('lang')).toBe('ru');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Шаг 1 из 2: Поле');
    cueline.destroy();
  });

  it('does not render the first popover until scroll and mask work finishes', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register(tour({ defaults: { animation: 'morph' }, steps: [{ id: 'one', target: '#one', title: 'One', body: '' }] }));
    const starting = cueline.start('welcome');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(document.querySelector('.cl-popover')).toBeNull();
    expect(await starting).toBe(true);
    expect(document.querySelector('.cl-popover')).not.toBeNull();
    cueline.destroy();
  });

  it('hides the old popover before morphing and reveals the new one afterwards', async () => {
    target('one');
    target('two');
    const cueline = createCueline();
    cueline.register(tour({ defaults: { animation: 'morph' } }));
    await cueline.start('welcome');
    const previous = document.querySelector('.cl-popover') as HTMLElement;
    const advancing = cueline.next();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(previous.classList.contains('cl-leaving')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(document.querySelector('.cl-popover')).toBeNull();
    await advancing;
    const current = document.querySelector('.cl-popover') as HTMLElement;
    expect(current).not.toBe(previous);
    expect(current.classList.contains('cl-awaiting-reveal')).toBe(false);
    expect(cueline.getState().stepIndex).toBe(1);
    cueline.destroy();
  });

  it('announces step changes in the configured locale', async () => {
    target('one');
    const cueline = createCueline({ locale: 'ru' });
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: 'Поле', body: '' }] }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-sr-only')?.textContent).toBe('Шаг 1 из 1: Поле');
    cueline.destroy();
  });

  it('uses the document background when the body background is transparent', async () => {
    target('one');
    const style = (element: Element) => ({
      backgroundColor: element === document.body ? 'rgba(0, 0, 0, 0)' : 'rgb(255, 255, 255)',
      colorScheme: 'normal',
      borderTopLeftRadius: '0px',
    }) as CSSStyleDeclaration;
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => style(element as Element));
    const cueline = createCueline();
    cueline.register(tour({ steps: [{ id: 'one', target: '#one', title: '', body: '' }] }));
    await cueline.start('welcome');
    expect(document.querySelector('.cl-popover')?.getAttribute('data-theme')).toBe('light');
    spy.mockRestore();
    cueline.destroy();
  });

  it('navigates backward cleanly past a skipped missing target without bouncing forward', async () => {
    target('one');
    target('three');
    const cueline = createCueline();
    cueline.register(tour({
      steps: [
        { id: 'one', target: '#one', title: 'First', body: '' },
        { id: 'two', target: '#missing-middle', title: 'Missing', body: '' },
        { id: 'three', target: '#three', title: 'Third', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(0);
    await cueline.next();
    expect(cueline.getState().stepIndex).toBe(2);
    expect(document.querySelector('.cl-counter')?.textContent).toBe('2 / 2');
    await cueline.previous();
    expect(cueline.getState().stepIndex).toBe(0);
    cueline.destroy();
  });

  it('skips hidden targets (display: none or [hidden]) instead of highlighting (0,0)', async () => {
    const hidden = target('hidden-one');
    hidden.setAttribute('hidden', '');
    target('visible-two');
    const cueline = createCueline();
    cueline.register(tour({
      steps: [
        { id: 'one', target: '#hidden-one', title: 'Hidden', body: '' },
        { id: 'two', target: '#visible-two', title: 'Visible', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(1);
    cueline.destroy();
  });

  it('auto-advances when advanceOn event fires on the target element', async () => {
    const rollBtn = target('roll-dice');
    target('end-turn');
    const cueline = createCueline();
    cueline.register(tour({
      steps: [
        { id: 'roll', target: '#roll-dice', title: 'Roll', body: '', advanceOn: { event: 'click' } },
        { id: 'turn', target: '#end-turn', title: 'End turn', body: '' },
      ],
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(0);
    rollBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cueline.getState().stepIndex).toBe(1);
    cueline.destroy();
  });

  it('supports coach mode as a non-blocking contextual hint with pulsing ring and close button', async () => {
    target('deck');
    const cueline = createCueline();
    cueline.register({
      id: 'turn-coach',
      version: 1,
      mode: 'coach',
      style: { preset: 'tabletop', accentColor: '#e2b354' },
      defaults: { animation: 'none' },
      steps: [{ id: 'draw', target: '#deck', title: 'Draw a card', body: 'Start your turn' }],
    });
    expect(await cueline.start('turn-coach')).toBe(true);
    const popover = document.querySelector('.cl-popover') as HTMLElement;
    expect(popover.getAttribute('aria-modal')).toBe('false');
    expect(popover.dataset.preset).toBe('tabletop');
    expect(document.querySelector('.cl-close')).not.toBeNull();
    expect(document.querySelector('.cl-highlight-ring')?.classList.contains('cl-ring-pulse')).toBe(true);
    (document.querySelector('.cl-close') as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(cueline.getState().isRunning).toBe(false);
    cueline.destroy();
  });

  it('supports beacons mode with interactive pins and popover toggling', async () => {
    target('hand');
    target('mana');
    const cueline = createCueline();
    cueline.register({
      id: 'board-hints',
      version: 1,
      mode: 'beacons',
      defaults: { animation: 'none' },
      steps: [
        { id: 'hand-hint', target: '#hand', title: 'Your Hand', body: 'Play cards from here' },
        { id: 'mana-hint', target: '#mana', title: 'Mana Pool', body: 'Spend mana per card' },
      ],
    });
    expect(await cueline.start('board-hints')).toBe(true);
    const beacons = document.querySelectorAll<HTMLButtonElement>('.cl-beacon');
    expect(beacons).toHaveLength(2);
    expect(document.querySelector('.cl-popover')).toBeNull();
    beacons[0]!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('.cl-title')?.textContent).toBe('Your Hand');
    (document.querySelector('.cl-close') as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('.cl-popover')).toBeNull();
    expect(cueline.getState().isRunning).toBe(true);
    cueline.destroy();
  });

  it('registers a unified Cueline bundle and resets progress cleanly', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register({
      version: 1,
      locale: 'ru',
      style: { preset: 'glass' },
      defaults: { animation: 'none', showProgress: 'both', showClose: true },
      tours: [
        { id: 't1', version: 1, mode: 'tour', steps: [{ id: 's1', target: '#one', title: 'Шаг', body: '' }] },
      ],
    });
    await cueline.start('t1');
    expect(document.querySelector<HTMLElement>('.cl-popover')?.dataset.preset).toBe('glass');
    expect(document.querySelector('.cl-progress-track')).not.toBeNull();
    expect(document.querySelector('.cl-next')?.textContent).toBe('Готово');
    await cueline.next();
    expect((await cueline.getProgress('t1'))?.completedVersion).toBe(1);
    await cueline.resetProgress('t1');
    expect(await cueline.getProgress('t1')).toBeNull();
    cueline.destroy();
  });

  it('locks page scroll when lockScroll is true and restores it on stop', async () => {
    target('one');
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'locked', target: '#one', title: 'Locked', body: '', lockScroll: true }],
    }));
    await cueline.start('welcome');
    expect(document.documentElement.style.overflow).toBe('hidden');
    const wheelEvent = new Event('wheel', { bubbles: true, cancelable: true });
    window.dispatchEvent(wheelEvent);
    expect(wheelEvent.defaultPrevented).toBe(true);
    cueline.stop();
    expect(document.documentElement.style.overflow).toBe('');
    cueline.destroy();
  });

  it('blocks all page clicks when allowInteraction is false even if backdrop is false', async () => {
    const one = target('one');
    const clicked = vi.fn();
    one.addEventListener('click', clicked);
    const cueline = createCueline();
    cueline.register(tour({
      steps: [{ id: 'blocked', target: '#one', title: 'Blocked', body: '', backdrop: false, allowInteraction: false }],
    }));
    await cueline.start('welcome');
    expect(document.querySelector<HTMLElement>('.cl-root')?.style.pointerEvents).toBe('auto');
    one.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(clicked).not.toHaveBeenCalled();
    cueline.destroy();
  });

  it('renders top/contain/controlled/expandable GIF media with lightbox', async () => {
    target('one');
    const cueline = createCueline({ locale: 'ru' });
    cueline.register(tour({
      steps: [{
        id: 'gif-step',
        target: '#one',
        title: 'GIF',
        body: 'Body',
        media: {
          type: 'gif',
          src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
          position: 'top',
          fit: 'contain',
          maxHeight: 200,
          controls: true,
          expandable: true,
        },
      }],
    }));
    await cueline.start('welcome');
    const popover = document.querySelector('.cl-popover')!;
    const wrap = popover.querySelector<HTMLElement>('.cl-media-wrap')!;
    expect(wrap.dataset.position).toBe('top');
    expect(popover.firstElementChild).toBe(wrap);
    const img = wrap.querySelector<HTMLImageElement>('img.cl-media')!;
    expect(img.style.objectFit).toBe('contain');
    expect(img.style.maxHeight).toBe('200px');
    const btns = Array.from(wrap.querySelectorAll<HTMLButtonElement>('.cl-media-btn'));
    expect(btns.map((b) => b.textContent)).toEqual(['Пауза', 'Повтор', 'Увеличить']);
    btns[2]!.click();
    const lightbox = document.querySelector('.cl-lightbox')!;
    expect(lightbox).not.toBeNull();
    // Clicking the lightbox close button must work even when allowInteraction is false!
    lightbox.querySelector<HTMLButtonElement>('.cl-lightbox-close')!.click();
    expect(document.querySelector('.cl-lightbox')).toBeNull();
    cueline.destroy();
  });

  it('suppresses host tours while Studio mode is active while still allowing previews', async () => {
    target('one');
    const cueline = createCueline();
    const t = tour();
    cueline.register(t);

    expect(await cueline.start('welcome')).toBe(true);
    expect(cueline.getState().isRunning).toBe(true);

    cueline.setStudioActive(true);
    expect(cueline.isStudioActive()).toBe(true);
    expect(cueline.getState().isRunning).toBe(false);
    expect(await cueline.start('welcome')).toBe(false);
    expect(cueline.getState().isRunning).toBe(false);

    expect(await cueline.preview(t, 0)).toBe(true);
    expect(cueline.getState().isRunning).toBe(true);
    expect(cueline.getState().isPreview).toBe(true);

    cueline.stop();
    cueline.setStudioActive(false);
    expect(cueline.isStudioActive()).toBe(false);
    expect(await cueline.start('welcome')).toBe(true);
    cueline.destroy();
  });

  it('advances exactly one step on backdropClick next without bleeding through', async () => {
    const one = target('one');
    target('two');
    const cueline = createCueline();
    cueline.register(tour({
      defaults: { animation: 'none', backdrop: true, allowInteraction: false, backdropClick: 'next' },
    }));
    await cueline.start('welcome');
    expect(cueline.getState().stepIndex).toBe(0);

    one.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    expect(cueline.getState().stepIndex).toBe(0);
    one.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(cueline.getState().stepIndex).toBe(1);
    cueline.destroy();
  });

  it('does not steal input focus during live preview updates', async () => {
    target('one');
    const editorInput = document.createElement('input');
    document.body.append(editorInput);
    editorInput.focus();
    expect(document.activeElement).toBe(editorInput);

    const cueline = createCueline();
    const t = tour();
    await cueline.preview(t, 0);
    expect(document.activeElement).toBe(editorInput);
    expect(document.querySelector('.cl-popover')).not.toBeNull();
    cueline.destroy();
  });

  it('applies per-viewport responsive step overrides and skips disabled mobile steps', async () => {
    target('one');
    target('two');
    const prevWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 480 });
    try {
      const cueline = createCueline();
      cueline.register(tour({
        steps: [
          {
            id: 'desktop-only',
            target: '#one',
            title: 'Desktop',
            body: '',
            responsive: { mobile: { enabled: false } },
          },
          {
            id: 'adaptive',
            target: '#one',
            title: 'Default title',
            body: 'Default body',
            lockScroll: false,
            responsive: {
              mobile: { target: '#two', title: 'Mobile title', lockScroll: true },
            },
          },
        ],
      }));

      expect(await cueline.start('welcome')).toBe(true);
      expect(cueline.getState().stepIndex).toBe(1);
      expect(document.querySelector('.cl-title')?.textContent).toBe('Mobile title');
      expect(document.documentElement.style.overflow).toBe('hidden');
      cueline.destroy();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevWidth });
    }
  });
});
